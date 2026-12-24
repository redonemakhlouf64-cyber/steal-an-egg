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
import { lookupRobloxProfile, RobloxLookupError, type RobloxProfile } from '../../lib/roblox';
import { ContentLockerIntegration, claimPopupConfig, isUsernameValid, validateUsername } from '../locker';
import { Icon } from './Icon';

export interface ClaimTarget {
  kind: 'reward' | 'server';
  name: string;
  /** Reward tag, e.g. "NEW DROP". */
  tag?: string | null;
  /** Category label for rewards; server ID + capacity line for servers. */
  detail?: string;
  /** Catalog slug for rewards, or server ID for private servers. Used for offer tracking. */
  selectionId: string;
  /** Local artwork of the selected reward, shown in the confirmation and locker stages. */
  image?: string | null;
}

export function rewardClaimTarget(item: RewardItem): ClaimTarget {
  return {
    kind: 'reward',
    name: item.name,
    selectionId: item.slug,
    tag: item.tag,
    detail: getCategory(item.category)?.label,
    image: `/assets/images/${item.slug}-320.webp`,
  };
}

export function serverClaimTarget(server: PrivateServer): ClaimTarget {
  return {
    kind: 'server',
    name: server.name,
    selectionId: server.serverId,
    detail: `Server ID: ${server.serverId} · ${server.capacity}`,
    image: null,
  };
}

interface ClaimDialogContextValue {
  openClaim: (target: ClaimTarget) => void;
}

const ClaimDialogContext = createContext<ClaimDialogContextValue | null>(null);

type ClaimStage = 'username' | 'lookup' | 'review' | 'locker';

/**
 * Owns the single claim popup used by the landing CLAIM button, reward cards,
 * item pages and private-server Join buttons. Only one popup can be open.
 *
 * Flow: CLAIM → username → public Roblox profile lookup → profile confirmation
 * (real avatar, username, display name, user ID + selected item) → VERIFY
 * → AdBlueMedia Content Locker stage. The landing page stays mounted behind the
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
  const [profile, setProfile] = useState<RobloxProfile | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lookupSequenceRef = useRef(0);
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
        lookupSequenceRef.current += 1;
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
  const lookupCopy = claimPopupConfig.lookup;
  const review = claimPopupConfig.review;
  const verification = claimPopupConfig.verification;
  const verb = isReward ? verification.claimVerb : verification.joinVerb;
  const validPreview = error === '' && username.trim() !== '' && isUsernameValid(username);
  const titleId = 'claim-dialog-title';
  const descId = 'claim-dialog-desc';
  const canAct = !isClosing;

  function handleDismiss(): void {
    lookupSequenceRef.current += 1;
    onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!canAct) return;
    const result = validateUsername(username);
    if (!result.ok) {
      setError(result.error);
      inputRef.current?.focus();
      return;
    }

    const sequence = lookupSequenceRef.current + 1;
    lookupSequenceRef.current = sequence;
    setError('');
    setUsername(result.value);
    setSubmittedUsername(result.value);
    setProfile(null);
    setAvatarFailed(false);
    setStage('lookup');

    try {
      const nextProfile = await lookupRobloxProfile(result.value);
      if (lookupSequenceRef.current !== sequence) return;
      setProfile(nextProfile);
      setStage('review');
    } catch (lookupError) {
      if (lookupSequenceRef.current !== sequence) return;
      const code = lookupError instanceof RobloxLookupError ? lookupError.code : 'unavailable';
      setProfile(null);
      setError(review.errors[code]);
      setStage('username');
    }
  }

  function handleVerify(): void {
    if (!canAct || !submittedUsername || !profile) return;
    setStage('locker');
  }

  function handleChangeUsername(): void {
    if (!canAct) return;
    lookupSequenceRef.current += 1;
    setError('');
    setProfile(null);
    setAvatarFailed(false);
    setStage('username');
  }

  function handleBackdropPointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    if (event.target === event.currentTarget) handleDismiss();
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
        <button type="button" className="claim-dialog__close" onClick={handleDismiss} aria-label={claimPopupConfig.closeLabel}>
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

        {stage === 'lookup' && (
          <div className="claim-popup__stage" ref={stageRef} tabIndex={-1} data-testid="claim-lookup">
            <p className="claim-popup__eyebrow">
              <Icon name="shield" size={14} />
              {lookupCopy.eyebrow}
            </p>
            <h2 className="claim-popup__title" id={titleId}>
              {lookupCopy.title}
            </h2>
            <p className="claim-popup__desc" id={descId}>
              {lookupCopy.description(submittedUsername)}
            </p>

            <div className="roblox-lookup" role="status" aria-live="polite">
              <div className="roblox-lookup__avatar" aria-hidden="true">
                <span className="roblox-spinner" />
              </div>
              <div className="roblox-lookup__content" aria-hidden="true">
                <span className="roblox-lookup__line roblox-lookup__line--title" />
                <span className="roblox-lookup__line" />
                <span className="roblox-lookup__line roblox-lookup__line--short" />
              </div>
              <span className="sr-only">{lookupCopy.status}</span>
            </div>

            <p className="claim-form__privacy">
              <Icon name="lock" size={13} />
              <span>{lookupCopy.privacyNote}</span>
            </p>
          </div>
        )}

        {stage === 'review' && profile && (
          <div
            className="claim-popup__stage claim-popup__stage--review"
            ref={stageRef}
            tabIndex={-1}
            data-testid="claim-review"
          >
            <div className="roblox-profile__brand-row">
              <span className="roblox-brand" aria-label={review.brandLabel}>
                <span className="roblox-brand__mark" aria-hidden="true" />
                <span className="roblox-brand__text">Roblox</span>
              </span>
              <span className="roblox-profile__found">
                <Icon name="checkCircle" size={12} />
                {review.foundLabel}
              </span>
            </div>
            <h2 className="claim-popup__title" id={titleId}>
              {review.title}
            </h2>
            <p className="claim-popup__desc" id={descId}>
              {review.description}
            </p>

            <div className="roblox-profile" data-testid="roblox-profile">
              <div className="roblox-profile__avatar">
                {profile.avatarUrl && !avatarFailed ? (
                  <img
                    className="roblox-profile__avatar-img"
                    src={profile.avatarUrl}
                    alt={review.avatarAlt(profile.username)}
                    width={72}
                    height={72}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : (
                  <span className="roblox-profile__avatar-fallback">
                    <Icon name="user" size={28} />
                    <span>{review.avatarUnavailable}</span>
                  </span>
                )}
              </div>
              <div className="roblox-profile__info">
                <span className="roblox-profile__label">{review.usernameLabel}</span>
                <span className="roblox-profile__username-row">
                  <strong className="roblox-profile__username">{profile.username}</strong>
                  {profile.hasVerifiedBadge && (
                    <span
                      className="roblox-profile__verified"
                      title={review.verifiedBadgeLabel}
                      aria-label={review.verifiedBadgeLabel}
                    >
                      <Icon name="checkCircle" size={13} />
                    </span>
                  )}
                </span>
                <dl className="roblox-profile__meta">
                  <div>
                    <dt>{review.displayNameLabel}</dt>
                    <dd>{profile.displayName}</dd>
                  </div>
                  <div>
                    <dt>{review.userIdLabel}</dt>
                    <dd>{profile.id}</dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="claim-review claim-review--item" data-testid="claim-selected-item">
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

        {stage === 'locker' && profile && (
          <div className="claim-popup__stage claim-popup__stage--locker" ref={stageRef} tabIndex={-1}>
            <div className="locker-heading">
              <div className="locker-heading__copy">
                <p className="claim-popup__eyebrow locker-heading__eyebrow">
                  <Icon name={isReward ? 'gift' : 'server'} size={14} />
                  {verb} {target.name}
                </p>
                <h2 className="claim-popup__title locker-heading__title" id={titleId}>
                  Unlock Your Reward
                </h2>
                <p className="claim-popup__desc claim-popup__stage-desc" id={descId}>
                  {verification.description}
                </p>
              </div>

              <div className="claim-locker-summary">
                <span className="claim-locker-summary__user">
                  {profile.avatarUrl && !avatarFailed ? (
                    <img
                      className="claim-locker-summary__avatar"
                      src={profile.avatarUrl}
                      alt=""
                      width={20}
                      height={20}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                    />
                  ) : (
                    <Icon name="user" size={13} />
                  )}
                  <span>{profile.username}</span>
                  <span className="claim-locker-summary__id">ID {profile.id}</span>
                </span>
                <span className="claim-locker-summary__item">
                  {isReward ? review.itemLabel : review.itemLabelServer}: <strong>{target.name}</strong>
                </span>
              </div>
            </div>

            <ContentLockerIntegration
              context={{
                kind: target.kind,
                name: target.name,
                selectionId: target.selectionId,
                username: profile.username,
                robloxUserId: profile.id,
                avatarUrl: profile.avatarUrl,
                image: target.image ?? null,
                tag: target.tag ?? null,
                detail: target.detail ?? null,
              }}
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
