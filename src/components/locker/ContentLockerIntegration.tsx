import type { CSSProperties } from 'react';
import {
  adnMediaConfig,
  getAdnMediaIntegrationState,
  type AdnMediaConfig,
  type AdnMediaOffer,
  type AdnMediaVerificationState,
} from './AdnMediaConfig';
import { AdnMediaLocker } from './AdnMediaLocker';

export interface ContentLockerContext {
  kind: 'reward' | 'server';
  name: string;
  username?: string;
}

export interface ContentLockerIntegrationProps {
  /** What the visitor is claiming or joining. Used for accessible context only. */
  context: ContentLockerContext;
  hidden?: boolean;
  position?: 'inline' | 'sticky' | 'overlay';
  width?: string;
  height?: string;
  className?: string;
  /**
   * Eligible offers from an authorized AdnMedia adapter. Empty by default;
   * nothing is fetched or fabricated in this build.
   */
  offers?: AdnMediaOffer[];
  /** Authoritative verification state from the official AdnMedia integration. */
  verification?: AdnMediaVerificationState;
  onSelectOffer?: (offer: AdnMediaOffer) => void;
  onOpenOffer?: (offer: AdnMediaOffer) => void;
  /** Optional config override, primarily for tests. */
  config?: AdnMediaConfig;
}

/**
 * ContentLockerIntegration
 * ------------------------
 * Isolated integration point for the AdnMedia Content Locker. In the default
 * state it fails closed: it loads no third-party scripts, makes no network
 * requests, loads no offers and never claims that anything was verified,
 * unlocked or delivered. All provider settings live in AdnMediaConfig.ts, and
 * the interface is composed from AdnMediaLocker, AdnMediaOfferList,
 * AdnMediaOfferCard and AdnMediaVerification.
 */
export function ContentLockerIntegration({
  context,
  hidden = adnMediaConfig.layout.hidden,
  position = adnMediaConfig.layout.position,
  width = adnMediaConfig.layout.width,
  height = adnMediaConfig.layout.height,
  className,
  offers = [],
  verification,
  onSelectOffer,
  onOpenOffer,
  config = adnMediaConfig,
}: ContentLockerIntegrationProps) {
  if (hidden) return null;

  const state = getAdnMediaIntegrationState(config);
  const style = {
    '--locker-width': width,
    '--locker-height': height,
  } as CSSProperties;

  return (
    <section
      className={`locker-integration locker-integration--${position} ${className ?? ''}`.trim()}
      style={style}
      aria-label={config.copy.regionLabel}
      data-component="ContentLockerIntegration"
      data-provider={config.provider}
      data-state={state}
      data-context={context.kind}
    >
      <AdnMediaLocker
        context={context}
        offers={offers}
        verification={verification}
        onSelectOffer={onSelectOffer}
        onOpenOffer={onOpenOffer}
        config={config}
      />
    </section>
  );
}
