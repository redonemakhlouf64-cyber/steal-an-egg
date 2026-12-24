import { adnMediaConfig, type AdnMediaConfig, type AdnMediaVerificationState } from './AdnMediaConfig';
import { Icon, type IconName } from '../ui/Icon';

export interface AdnMediaVerificationProps {
  /** Authoritative state supplied by the official AdnMedia integration. */
  state: AdnMediaVerificationState;
  /** Title of the offer the state refers to, when one is selected. */
  offerTitle?: string | null;
  config?: AdnMediaConfig;
}

interface VerificationPresentation {
  icon: IconName;
  tone: 'idle' | 'pending' | 'completed' | 'failed';
  message: string;
}

function present(state: AdnMediaVerificationState, config: AdnMediaConfig): VerificationPresentation {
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
 * Displays only the verification state handed to it by the integration
 * layer. It has no timers, simulated progress or automatic success: a
 * 'completed' state is shown only when the official AdnMedia response has
 * already confirmed completion.
 */
export function AdnMediaVerification({
  state,
  offerTitle,
  config = adnMediaConfig,
}: AdnMediaVerificationProps) {
  const view = present(state, config);

  return (
    <div
      className={`adn-verification adn-verification--${view.tone}`}
      role="status"
      aria-live="polite"
      data-component="AdnMediaVerification"
      data-state={state}
    >
      <span className="adn-verification__icon" aria-hidden="true">
        <Icon name={view.icon} size={15} />
      </span>
      <span className="adn-verification__text">
        {offerTitle && <strong>{offerTitle}</strong>}
        <span>{view.message}</span>
      </span>
    </div>
  );
}
