import {
  adBlueMediaConfig,
  type AdBlueMediaConfig,
  type AdBlueMediaVerificationState,
} from './AdBlueMediaConfig';
import { Icon, type IconName } from '../ui/Icon';

export interface AdBlueMediaVerificationProps {
  /** Authoritative state supplied by the server-backed AdBlueMedia integration. */
  state: AdBlueMediaVerificationState;
  /** Title of the offer the state refers to, when one is selected. */
  offerTitle?: string | null;
  /** Optional context message for pending/unavailable checks. */
  message?: string | null;
  config?: AdBlueMediaConfig;
}

interface VerificationPresentation {
  icon: IconName;
  tone: 'idle' | 'pending' | 'completed' | 'failed';
  message: string;
}

function present(state: AdBlueMediaVerificationState, config: AdBlueMediaConfig): VerificationPresentation {
  switch (state) {
    case 'completed':
      return { icon: 'checkCircle', tone: 'completed', message: config.copy.completedVerification };
    case 'failed':
      return { icon: 'alert', tone: 'failed', message: config.copy.failedVerification };
    case 'awaiting_completion':
      return { icon: 'clock', tone: 'pending', message: config.copy.awaitingVerification };
    case 'pending':
      return { icon: 'clock', tone: 'pending', message: config.copy.pendingVerification };
    default:
      return { icon: 'shield', tone: 'idle', message: config.copy.idleVerification };
  }
}

/**
 * Displays only the verification state returned by our backend. It has no
 * fake timers, simulated progress or automatic success: 'completed' appears
 * only after a real AdBlueMedia lead has been correlated by the server.
 */
export function AdBlueMediaVerification({
  state,
  offerTitle,
  message,
  config = adBlueMediaConfig,
}: AdBlueMediaVerificationProps) {
  const view = present(state, config);

  return (
    <div
      className={`adn-verification adn-verification--${view.tone}`}
      role="status"
      aria-live="polite"
      data-component="AdBlueMediaVerification"
      data-state={state}
    >
      <span className="adn-verification__icon" aria-hidden="true">
        <Icon name={view.icon} size={15} />
      </span>
      <span className="adn-verification__text">
        {offerTitle && <strong>{offerTitle}</strong>}
        <span>{message ?? view.message}</span>
      </span>
    </div>
  );
}
