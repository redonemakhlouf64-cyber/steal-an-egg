import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  AdBlueMediaError,
  fetchAdBlueMediaOffers,
  isAbortError,
  verifyAdBlueMediaCompletion,
} from '../../lib/adBlueMedia';
import {
  adBlueMediaConfig,
  getAdBlueMediaIntegrationState,
  type AdBlueMediaConfig,
  type AdBlueMediaOffer,
  type AdBlueMediaVerificationState,
} from './AdBlueMediaConfig';
import { AdBlueMediaLocker } from './AdBlueMediaLocker';
import { RewardShowcase } from './RewardShowcase';
import { Icon } from '../ui/Icon';

export interface ContentLockerContext {
  kind: 'reward' | 'server';
  name: string;
  /** Catalog slug for rewards, or server ID for private servers. */
  selectionId: string;
  username?: string;
  /** Real public Roblox user ID returned by the profile lookup, when available. */
  robloxUserId?: number;
  /** Real Roblox avatar thumbnail URL, when available. */
  avatarUrl?: string | null;
  /** Real local artwork of the selected catalog reward, when available. */
  image?: string | null;
  /** Catalog tag of the selected reward, when available. */
  tag?: string | null;
  /** Category label for rewards or server detail for private servers. */
  detail?: string | null;
}

export interface ContentLockerIntegrationProps {
  /** What the visitor is claiming or joining. Used for the offer session. */
  context: ContentLockerContext;
  hidden?: boolean;
  position?: 'inline' | 'sticky' | 'overlay';
  width?: string;
  height?: string;
  className?: string;
  /** Optional config override, primarily for tests. */
  config?: AdBlueMediaConfig;
}

type LoadState = 'loading' | 'ready' | 'error';

interface LoadFailure {
  code: string;
  title: string;
  message: string;
  canRetry: boolean;
}

const MAX_VISIBLE_OFFERS = 4;

function describeLoadFailure(error: unknown, config: AdBlueMediaConfig): LoadFailure {
  const { copy } = config;
  if (error instanceof AdBlueMediaError) {
    switch (error.code) {
      case 'configuration_missing':
      case 'provider_auth_failed':
        return {
          code: error.code,
          title: copy.configurationMissingTitle,
          message: copy.configurationMissingMessage,
          canRetry: false,
        };
      case 'invalid_request':
        return {
          code: error.code,
          title: copy.unavailableTitle,
          message: 'The selected reward or Roblox profile is missing. Reopen the locker and try again.',
          canRetry: false,
        };
      case 'rate_limited':
        return {
          code: error.code,
          title: copy.unavailableTitle,
          message: error.message,
          canRetry: true,
        };
      default:
        return {
          code: error.code,
          title: copy.unavailableTitle,
          message: copy.unavailableMessage,
          canRetry: true,
        };
    }
  }
  return {
    code: 'unavailable',
    title: copy.unavailableTitle,
    message: copy.unavailableMessage,
    canRetry: true,
  };
}

/**
 * ContentLockerIntegration
 * ------------------------
 * Real AdBlueMedia Content Locker. The browser only calls same-origin
 * `/api/adbluemedia/*` Netlify Functions; the Offers API key stays server-side.
 *
 * - Fetches real offers (up to 10 from the API; four are displayed).
 * - Opens each offer link in a new tab with provider `s1`/`s2` tracking.
 * - Polls the backend every 15 seconds after an offer is opened.
 * - Marks an offer complete only when the backend has matched a real
 *   AdBlueMedia lead to this visit session, reward and selected offer.
 * - Never treats a click or an open tab as completion.
 */
export function ContentLockerIntegration({
  context,
  hidden = adBlueMediaConfig.layout.hidden,
  position = adBlueMediaConfig.layout.position,
  width = adBlueMediaConfig.layout.width,
  height = adBlueMediaConfig.layout.height,
  className,
  config = adBlueMediaConfig,
}: ContentLockerIntegrationProps) {
  const { copy } = config;
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [loadFailure, setLoadFailure] = useState<LoadFailure | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [offers, setOffers] = useState<AdBlueMediaOffer[]>([]);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [completedOfferIds, setCompletedOfferIds] = useState<ReadonlySet<string>>(() => new Set());
  const [verification, setVerification] = useState<AdBlueMediaVerificationState>('idle');
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null);
  const [isPolling, setIsPolling] = useState(false);

  const username = context.username;
  const robloxUserId = context.robloxUserId;
  const selectionId = context.selectionId;
  const selectionKind = context.kind;

  // Fetch real eligible offers whenever the locker opens for a selection.
  useEffect(() => {
    const controller = new AbortController();
    setLoadState('loading');
    setLoadFailure(null);
    setOffers([]);
    setSessionToken(null);
    setExpiresAt(null);
    setSelectedOfferId(null);
    setCompletedOfferIds(new Set());
    setVerification('idle');
    setVerificationMessage(null);
    setIsPolling(false);

    if (!username || !robloxUserId || !selectionId) {
      setLoadFailure({
        code: 'invalid_request',
        title: copy.unavailableTitle,
        message: 'The Roblox profile or selected reward is missing. Reopen the locker and try again.',
        canRetry: false,
      });
      setLoadState('error');
      return () => controller.abort();
    }

    void (async () => {
      try {
        const result = await fetchAdBlueMediaOffers(
          {
            username,
            robloxUserId,
            selection: { kind: selectionKind, id: selectionId },
          },
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        setOffers(result.offers.slice(0, MAX_VISIBLE_OFFERS));
        setSessionToken(result.sessionToken);
        setExpiresAt(result.expiresAt);
        setLoadState('ready');
      } catch (error) {
        if (controller.signal.aborted || isAbortError(error)) return;
        setLoadFailure(describeLoadFailure(error, config));
        setLoadState('error');
      }
    })();

    return () => controller.abort();
    // Config is a stable module constant in production; test overrides are expected to be stable too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionKind, selectionId, username, robloxUserId, reloadToken]);

  const selectedOffer = useMemo(
    () => offers.find((offer) => offer.id === selectedOfferId) ?? null,
    [offers, selectedOfferId],
  );

  // Poll the backend only after the visitor has opened an offer link.
  useEffect(() => {
    if (!isPolling || !selectedOffer || !sessionToken || !expiresAt) return;
    const controller = new AbortController();
    let cancelled = false;
    let timer: number | null = null;
    const pollIntervalMs = config.officialDocumentation.verificationPollIntervalMs;

    const schedule = (delayMs: number) => {
      if (cancelled) return;
      timer = window.setTimeout(() => {
        void run();
      }, delayMs);
    };

    async function run(): Promise<void> {
      if (cancelled || !selectedOffer || !sessionToken || !expiresAt) return;
      if (Date.parse(expiresAt) <= Date.now()) {
        setVerification('failed');
        setVerificationMessage(copy.sessionExpiredMessage);
        setIsPolling(false);
        return;
      }

      try {
        const result = await verifyAdBlueMediaCompletion(
          { sessionToken, offerToken: selectedOffer.verificationToken },
          { signal: controller.signal },
        );
        if (cancelled) return;
        if (result.status === 'completed') {
          setCompletedOfferIds((previous) => {
            const next = new Set(previous);
            next.add(selectedOffer.id);
            return next;
          });
          setVerification('completed');
          setVerificationMessage(null);
          setIsPolling(false);
          return;
        }
        setVerification('awaiting_completion');
        setVerificationMessage(null);
        schedule(pollIntervalMs);
      } catch (error) {
        if (cancelled || isAbortError(error)) return;
        if (error instanceof AdBlueMediaError) {
          if (error.code === 'invalid_session') {
            setVerification('failed');
            setVerificationMessage(copy.sessionExpiredMessage);
            setIsPolling(false);
            return;
          }
          if (error.code === 'configuration_missing' || error.code === 'verification_unavailable') {
            setVerification('failed');
            setVerificationMessage(copy.verificationUnavailableMessage);
            setIsPolling(false);
            return;
          }
          if (error.code === 'rate_limited') {
            setVerification('pending');
            setVerificationMessage(copy.verificationMessage);
            schedule((error.retryAfterSeconds ?? Math.ceil(pollIntervalMs / 1000)) * 1000);
            return;
          }
          setVerification('pending');
          setVerificationMessage(copy.verificationMessage);
          schedule(pollIntervalMs);
          return;
        }
        setVerification('pending');
        setVerificationMessage(copy.verificationMessage);
        schedule(pollIntervalMs);
      }
    }

    void run();
    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      controller.abort();
    };
  }, [isPolling, selectedOffer, sessionToken, expiresAt, config, copy]);

  if (hidden) return null;

  const integrationState = getAdBlueMediaIntegrationState(config);
  const style = {
    '--locker-width': width,
    '--locker-height': height,
  } as CSSProperties;

  function handleRetry(): void {
    setReloadToken((token) => token + 1);
  }

  function handleSelectOffer(offer: AdBlueMediaOffer): void {
    setIsPolling(false);
    setSelectedOfferId(offer.id);
    setVerification(completedOfferIds.has(offer.id) ? 'completed' : 'idle');
    setVerificationMessage(null);
  }

  function handleOpenOffer(offer: AdBlueMediaOffer): void {
    if (completedOfferIds.has(offer.id)) return;
    setSelectedOfferId(offer.id);
    setVerification('awaiting_completion');
    setVerificationMessage(null);
    setIsPolling(true);
  }

  const unlockComplete = loadState === 'ready' && verification === 'completed';

  return (
    <section
      className={`locker-integration locker-integration--${position} ${className ?? ''}`.trim()}
      style={style}
      aria-label={copy.regionLabel}
      data-component="ContentLockerIntegration"
      data-provider={config.provider}
      data-state={loadState === 'ready' ? integrationState : loadState}
      data-context={context.kind}
      data-roblox-user-id={context.robloxUserId}
    >
      <div className="locker-progress" data-component="LockerProgress">
        <ol className="locker-steps" aria-label={copy.stepsLabel}>
          <li className="locker-step is-done" data-step="account">
            <span className="locker-step__marker" aria-hidden="true">
              <Icon name="check" size={14} />
            </span>
            <span className="locker-step__label">{copy.stepAccount}</span>
          </li>
          <li className="locker-step is-done" data-step="reward">
            <span className="locker-step__marker" aria-hidden="true">
              <Icon name="check" size={14} />
            </span>
            <span className="locker-step__label">{copy.stepReward}</span>
          </li>
          <li
            className={`locker-step${unlockComplete ? ' is-done' : ' is-current'}`}
            data-step="unlock"
            aria-current={unlockComplete ? undefined : 'step'}
          >
            <span className="locker-step__marker" aria-hidden="true">
              <Icon name={unlockComplete ? 'check' : 'lock'} size={14} />
            </span>
            <span className="locker-step__label">{copy.stepUnlock}</span>
          </li>
        </ol>
      </div>

      <RewardShowcase
        kind={context.kind}
        name={context.name}
        selectionId={context.selectionId}
        image={context.image}
        tag={context.tag}
        detail={context.detail}
      />

      {loadState === 'loading' && (
        <div
          className="adn-locker adn-locker--loading"
          data-component="AdBlueMediaLocker"
          data-state="loading"
          data-context-kind={context.kind}
          data-roblox-user-id={context.robloxUserId}
        >
          <div className="adn-loading" role="status" aria-live="polite">
            <span className="roblox-spinner" aria-hidden="true" />
            <span className="adn-loading__text">
              <strong>{copy.loadingTitle}</strong>
              <span>{copy.loadingMessage}</span>
            </span>
          </div>
          <div className="adn-loading__grid" aria-hidden="true">
            {[0, 1, 2, 3].map((index) => (
              <span className="adn-loading__card" key={index}>
                <span className="adn-loading__line adn-loading__line--title" />
                <span className="adn-loading__line" />
                <span className="adn-loading__line adn-loading__line--short" />
                <span className="adn-loading__button" />
              </span>
            ))}
          </div>
          <span className="sr-only">{copy.loadingStatus}</span>
        </div>
      )}

      {loadState === 'error' && loadFailure && (
        <div
          className="adn-locker adn-locker--error"
          data-component="AdBlueMediaLocker"
          data-state="error"
          data-error-code={loadFailure.code}
          data-context-kind={context.kind}
          data-roblox-user-id={context.robloxUserId}
        >
          <div className="adn-error" role="alert">
            <h3 className="adn-error__title">
              <Icon name="alert" size={15} />
              {loadFailure.title}
            </h3>
            <p className="adn-error__message">{loadFailure.message}</p>
            {loadFailure.canRetry && (
              <button type="button" className="adn-error__retry" onClick={handleRetry}>
                <Icon name="refresh" size={14} />
                <span>{copy.retryLabel}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {loadState === 'ready' && (
        <AdBlueMediaLocker
          context={context}
          offers={offers}
          selectedOfferId={selectedOfferId}
          completedOfferIds={completedOfferIds}
          verification={verification}
          verificationMessage={verificationMessage}
          onSelectOffer={handleSelectOffer}
          onOpenOffer={handleOpenOffer}
          config={config}
        />
      )}
    </section>
  );
}
