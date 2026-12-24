import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { getCategory, type PrivateServer, type RewardItem } from '../../data/catalog';
import { prefersReducedMotion } from '../../lib/a11y';
import { ContentLockerIntegration, claimPopupConfig, isUsernameValid, validateUsername } from '../locker';
import { Icon } from './Icon';

export interface ClaimTarget {
  kind: 'reward' | 'server';
  name: string;
  /** Reward tag, e.g. "NEW DROP". */
  tag?: string | null;
  /** Category label for rewards; server ID + capacity line for servers. */
  detail?: string;
  /** Local artwork of the selected reward, shown in the confirmation and locker stages. */
  image?: string | null;
}

export function rewardClaimTarget(item: RewardItem): ClaimTarget {
  return {
    kind: 'reward',
    name: item.name,
    tag: item.tag,
    detail: getCategory(item.category)?.label,
    image: `/assets/images/${item.slug}-320.webp`,
  };
}

export function serverClaimTarget(server: PrivateServer): ClaimTarget {
  return {
    kind: 'server',
    name: server.name,
    detail: `Server ID: ${server.serverId} · ${server.capacity}`,
    image: null,
  };
}

interface ClaimDialogContextValue {
  openClaim: (target: ClaimTarget) => void;
}

const ClaimDialogContext = createContext<ClaimDialogContextValue | null>(null);

type ClaimStage = 'username' | 'review' | 'locker';

/**
 * Owns the single claim popup used by the landing CLAIM button, reward cards,
 * item pages and private-server Join buttons. Only one popup can be open.
 *
 * Flow: CLAIM → username → confirmation (selected item + username) → VERIFY
 * → AdnMedia Content Locker stage. The landing page stays mounted behind the
 * overlay the whole time and no step navigates away or redirects.
 */
export function ClaimDialogProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<ClaimTarget | null>(null);
  const [openSequence, setOpenSequence] = useState(0);
  const [isClosing, setIsClosing] = useState(false);
  const targetRef = useRef<ClaimTarget | null>(null);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  const openClaim = useCallback((next: ClaimTarget) => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    closingRef.current = false;
    targetRef.current = next;
    setIsClosing(false);
    // A new sequence key remounts the dialog so stage/username/error start clean
    // on the very first render (no stale value flash when reopening).
    setOpenSequence((sequence) => sequence + 1);
    setTarget(next);
  }, []);

  const close = useCallback(() => {
    if (!targetRef.current || closingRef.current) return;
    closingRef.current = true;
    setIsClosing(true);
    const delay = prefersReducedMotion() ? 0 : 180;
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      closingRef.current = false;
      targetRef.current = null;
      setTarget(null);
      setIsClosing(false);
    }, delay);
  }, []);

  useEffect(
    () => () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    },
    [],
  );

  const value = useMemo(() => ({ openClaim }), [openClaim]);

  return (
    <ClaimDialogContext.Provider value={value}>
      {children}
      <ClaimDialog key={openSequence} target={target} isClosing={isClosing} onClose={close} />
    </ClaimDialogContext.Provider>
  );
}

export function useClaimDialog(): ClaimDialogContextValue {
  const context = useContext(ClaimDialogContext);
  if (!context) throw new Error('useClaimDialog must be used inside ClaimDialogProvider');
  return context;
}

interface ClaimDialogProps {
  target: ClaimTarget | null;
  isClosing: boolean;
  onClose: () => void;
}

function ClaimDialog({ target, isClosing, onClose }: ClaimDialogProps) {
  const [stage, setStage] = useState<ClaimStage>('username');
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [submittedUsername, setSubmittedUsername] = useState('');

  const dialogRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isOpen = target !== null;

  // Keep focus inside the popup: input first, then the active stage.
  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      if (stage === 'username') inputRef.current?.focus();
      else stageRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [isOpen, stage, target]);

  // Scroll lock, Escape, focus trap and focus restoration.
  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'),
      );
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !dialog.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!target || typeof document === 'undefined') return null;

  const isReward = target.kind === 'reward';
  const intro = isReward ? claimPopupConfig.reward : claimPopupConfig.server;
  const usernameConfig = claimPopupConfig.username;
  const review = claimPopupConfig.review;
  const verification = claimPopupConfig.verification;
  const verb = isReward ? verification.claimVerb : verification.joinVerb;
  const validPreview = error === '' && username.trim() !== '' && isUsernameValid(username);
  const titleId = 'claim-dialog-title';
  const descId = 'claim-dialog-desc';
  const canAct = !isClosing;

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!canAct) return;
    const result = validateUsername(username);
    if (!result.ok) {
      setError(result.error);
      inputRef.current?.focus();
      return;
    }
    setError('');
    setUsername(result.value);
    setSubmittedUsername(result.value);
    setStage('review');
  }

  function handleVerify(): void {
    if (!canAct || !submittedUsername) return;
    setStage('locker');
  }

  function handleChangeUsername(): void {
    if (!canAct) return;
    setError('');
    setStage('username');
  }

  function handleBackdropPointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    if (event.target === event.currentTarget) onClose();
  }

  return createPortal(
    <div
      className={`claim-dialog__overlay${isClosing ? ' is-closing' : ''}`}
      data-component="ClaimDialog"
      onPointerDown={handleBackdropPointerDown}
    >
      <div
        ref={dialogRef}
        className="claim-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        data-stage={stage}
        tabIndex={-1}
      >
        <button type="button" className="claim-dialog__close" onClick={onClose} aria-label={claimPopupConfig.closeLabel}>
          <Icon name="close" size={18} />
        </button>

        {stage === 'username' && (
          <div className="claim-popup__stage">
            <p className="claim-popup__eyebrow">
              <Icon name={isReward ? 'gift' : 'server'} size={14} />
              {intro.eyebrow}
            </p>
            <h2 className="claim-popup__title" id={titleId}>
              {intro.title(target.name)}
            </h2>
            <p className="claim-popup__desc" id={descId}>
              {intro.description(target.name)}
            </p>

            {(target.tag || target.detail) && (
              <div className="claim-popup__context">
                {target.tag && <span className="tag-badge">{target.tag}</span>}
                {target.detail && (
                  <span className="meta-chip">
                    {!isReward && <Icon name="server" size={12} />}
                    {target.detail}
                  </span>
                )}
              </div>
            )}

            <form className="claim-form" onSubmit={handleSubmit} noValidate>
              <label className="claim-form__label" htmlFor="claim-username">
                {usernameConfig.label}
              </label>
              <div className={`claim-form__field${error ? ' has-error' : ''}`}>
                <span className="claim-form__icon" aria-hidden="true">
                  <Icon name="user" size={17} />
                </span>
                <input
                  ref={inputRef}
                  id="claim-username"
                  name="username"
                  type="text"
                  className="claim-form__input"
                  placeholder={usernameConfig.placeholder}
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value);
                    if (error) setError('');
                  }}
                  maxLength={usernameConfig.maxLength}
                  autoComplete={usernameConfig.autoComplete}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={`claim-username-hint${error ? ' claim-username-error' : ''}`}
                />
                {validPreview && (
                  <span className="claim-form__valid" aria-hidden="true">
                    <Icon name="checkCircle" size={17} />
                  </span>
                )}
              </div>
              {error && (
                <p className="claim-form__error" id="claim-username-error" role="alert">
                  <Icon name="alert" size={14} />
                  <span>{error}</span>
                </p>
              )}
              <p className="claim-form__hint" id="claim-username-hint">
                {usernameConfig.helper}
              </p>
              <button type="submit" className="claim-form__submit" disabled={!canAct}>
                <Icon name="shield" size={17} />
                <span>{usernameConfig.submitLabel}</span>
                <Icon name="arrowRight" size={16} />
              </button>
              <p className="claim-form__privacy">
                <Icon name="lock" size={13} />
                <span>{usernameConfig.privacyNote}</span>
              </p>
            </form>
          </div>
        )}

        {stage === 'review' && (
          <div className="claim-popup__stage" ref={stageRef} tabIndex={-1} data-testid="claim-review">
            <p className="claim-popup__eyebrow">
              <Icon name="shield" size={14} />
              {review.eyebrow}
            </p>
            <h2 className="claim-popup__title" id={titleId}>
              {review.title}
            </h2>
            <p className="claim-popup__desc" id={descId}>
              {review.description}
            </p>

            <div className="claim-review">
              <div className="claim-review__item">
                <div className="claim-review__art" aria-hidden="true">
                  {target.image ? (
                    <img src={target.image} alt="" width={52} height={52} decoding="async" />
                  ) : (
                    <Icon name={isReward ? 'gift' : 'server'} size={24} />
                  )}
                </div>
                <div className="claim-review__field">
                  <span className="claim-review__label">
                    {isReward ? review.itemLabel : review.itemLabelServer}
                  </span>
                  <strong className="claim-review__value">{target.name}</strong>
                  {target.detail && <span className="claim-review__sub">{target.detail}</span>}
                </div>
              </div>
              <div className="claim-review__user">
                <span className="claim-review__label">{review.usernameLabel}</span>
                <strong className="claim-review__value claim-review__value--user">
                  <Icon name="user" size={14} />
                  {submittedUsername}
                </strong>
              </div>
            </div>

            <button type="button" className="claim-form__submit claim-review__verify" onClick={handleVerify} disabled={!canAct}>
              <Icon name="shield" size={17} />
              <span>{isReward ? review.verifyLabel : review.verifyJoinLabel}</span>
              <Icon name="arrowRight" size={16} />
            </button>
            <div className="claim-popup__actions">
              <button type="button" className="claim-popup__back" onClick={handleChangeUsername} disabled={!canAct}>
                <Icon name="arrowLeft" size={15} />
                <span>{review.backLabel}</span>
              </button>
            </div>
            <p className="claim-popup__disclaimer">{verification.disclaimer}</p>
          </div>
        )}

        {stage === 'locker' && (
          <div className="claim-popup__stage claim-popup__stage--locker" ref={stageRef} tabIndex={-1}>
            <h2 className="claim-popup__claim-title" id={titleId}>
              <span>{verb}:</span> <strong>{target.name}</strong>
            </h2>
            <p className="claim-popup__stage-desc" id={descId}>
              {verification.description}
            </p>

            <div className="claim-locker-summary">
              <span className="claim-locker-summary__user">
                <Icon name="user" size={13} />
                {submittedUsername}
              </span>
              <span className="claim-locker-summary__item">
                {isReward ? review.itemLabel : review.itemLabelServer}: <strong>{target.name}</strong>
              </span>
            </div>

            <ContentLockerIntegration
              context={{ kind: target.kind, name: target.name, username: submittedUsername }}
            />

            <div className="claim-popup__actions">
              <button
                type="button"
                className="claim-popup__back"
                onClick={handleChangeUsername}
                disabled={!canAct}
              >
                <Icon name="arrowLeft" size={15} />
                <span>{verification.backLabel}</span>
              </button>
            </div>
            <p className="claim-popup__disclaimer">{verification.disclaimer}</p>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
