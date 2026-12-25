import {
  adBlueMediaConfig,
  type AdBlueMediaConfig,
  type AdBlueMediaVerificationState,
} from './AdBlueMediaConfig';
import { Icon, type IconName } from '../ui/Icon';

export interface AdBlueMediaVerificationProps {
  /** Authoritative state supplied by the server-backed AdBlueMedia integration. */
  state: AdBlueMediaVerificationState;
  /** Real seconds until the next scheduled server check, when one is pending. */
  secondsToNextCheck?: number | null;
  /** Optional context message for pending/unavailable checks. */
  message?: string | null;
  config?: AdBlueMediaConfig;
}

interface VerificationPresentation {
  icon: IconName;
  title: string;
  meta: string;
  detail: string;
}

function present(
  state: AdBlueMediaVerificationState,
  secondsToNextCheck: number | null | undefined,
  message: string | null | undefined,
  config: AdBlueMediaConfig,
): VerificationPresentation {
  const { copy } = config;
  const pollSeconds = Math.max(1, Math.round(config.officialDocumentation.verificationPollIntervalMs / 1000));
  const nextCheck =
    typeof secondsToNextCheck === 'number' ? `Next check in ${Math.max(0, secondsToNextCheck)}s` : 'Checking now…';

  switch (state) {
    case 'completed':
      return {
        icon: 'checkCircle',
        title: copy.verificationCompletedTitle,
        meta: 'Verified by provider',
        detail: copy.completedVerification,
      };
    case 'failed':
      return {
        icon: 'alert',
        title: copy.verificationFailedTitle,
        meta: 'Verification unavailable',
        detail: message ?? copy.failedVerification,
      };
    case 'awaiting_completion':
      return {
        icon: 'clock',
        title: copy.verificationCheckingTitle,
        meta: nextCheck,
        detail: copy.awaitingVerification,
      };
    case 'pending':
      return {
        icon: 'clock',
        title: copy.verificationCheckingTitle,
        meta: nextCheck,
        detail: copy.pendingVerification,
      };
    default:
      return {
        icon: 'clock',
        title: copy.verificationIdleTitle,
        meta: `Checks every ${pollSeconds}s`,
        detail: copy.idleVerification,
      };
  }
}

/**
 * Compact verification timer line shown directly below the real offers.
 * Displays only the verification state returned by our backend and the real
 * countdown to the next scheduled poll. It has no fake timers, simulated
 * progress or automatic success: confirmation appears only after a real
 * AdBlueMedia lead has been correlated by the server.
 */
export function AdBlueMediaVerification({
  state,
  secondsToNextCheck,
  message,
  config = adBlueMediaConfig,
}: AdBlueMediaVerificationProps) {
  const view = present(state, secondsToNextCheck, message, config);
  const isChecking = state === 'awaiting_completion' || state === 'pending';

  return (
    <div
      className={`adn-verification adn-verification--${isChecking ? 'pending' : state === 'idle' ? 'idle' : state}`}
      role="status"
      aria-live="polite"
      title={view.detail}
      data-component="AdBlueMediaVerification"
      data-state={state}
      data-next-check={typeof secondsToNextCheck === 'number' ? String(secondsToNextCheck) : undefined}
    >
      <span className="adn-verification__icon" aria-hidden="true">
        <Icon name={view.icon} size={15} />
      </span>
      <span className="adn-verification__text">
        <strong className="adn-verification__title">{view.title}</strong>
        <span className="adn-verification__meta">{view.meta}</span>
        <span className="sr-only">{view.detail}</span>
      </span>
    </div>
  );
}
