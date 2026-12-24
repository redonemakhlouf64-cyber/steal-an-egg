import { useState } from 'react';
import {
  adnMediaConfig,
  getAdnMediaIntegrationState,
  type AdnMediaConfig,
  type AdnMediaOffer,
  type AdnMediaVerificationState,
} from './AdnMediaConfig';
import { Icon } from '../ui/Icon';
import { AdnMediaOfferList } from './AdnMediaOfferList';
import { AdnMediaVerification } from './AdnMediaVerification';

export interface AdnMediaLockerContext {
  kind: 'reward' | 'server';
  name: string;
  username?: string;
}

export interface AdnMediaLockerProps {
  context: AdnMediaLockerContext;
  /**
   * Eligible offers supplied by an authorized AdnMedia adapter. Empty by
   * default: no offers are bundled, mocked or fabricated in this build.
   */
  offers?: AdnMediaOffer[];
  /** Authoritative verification state from the official integration. */
  verification?: AdnMediaVerificationState;
  onSelectOffer?: (offer: AdnMediaOffer) => void;
  onOpenOffer?: (offer: AdnMediaOffer) => void;
  config?: AdnMediaConfig;
}

/**
 * AdnMediaLocker
 * --------------
 * The provider-agnostic locker body. In the default state the official
 * AdnMedia documentation/field mapping is missing, so it renders the compact
 * green pending panel (plus the exact list of missing integration inputs) and
 * makes no network requests, loads no third-party scripts and reveals no
 * offers. When a future authorized adapter supplies real offers and an
 * authoritative verification state, it renders the selected-offer panel, the
 * scrollable offer grid and the verification status.
 */
export function AdnMediaLocker({
  context,
  offers = [],
  verification = 'idle',
  onSelectOffer,
  onOpenOffer,
  config = adnMediaConfig,
}: AdnMediaLockerProps) {
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const integrationState = getAdnMediaIntegrationState(config);
  const selectedOffer = offers.find((offer) => offer.id === selectedOfferId) ?? null;

  function handleSelect(offer: AdnMediaOffer): void {
    setSelectedOfferId(offer.id);
    onSelectOffer?.(offer);
  }

  if (integrationState !== 'ready') {
    return (
      <div
        className="adn-locker adn-locker--pending"
        data-component="AdnMediaLocker"
        data-state={integrationState}
        data-context-kind={context.kind}
      >
        <div className="locker-integration__box">
          <h3 className="locker-integration__heading">
            <Icon name="shield" size={15} />
            {config.copy.title}
          </h3>
          <p className="locker-integration__message">{config.copy.message}</p>
          <p className="locker-integration__status" role="status">
            <Icon name="lock" size={16} />
            {config.copy.statusLabel}
          </p>
          <p className="locker-integration__note">{config.copy.note}</p>
        </div>
        <div className="adn-locker__missing">
          <p className="adn-locker__missing-label">
            <Icon name="info" size={13} />
            {config.copy.missingLabel}
          </p>
          <ul>
            {config.copy.missingItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div
      className="adn-locker"
      data-component="AdnMediaLocker"
      data-state={integrationState}
      data-context-kind={context.kind}
    >
      {selectedOffer && (
        <section
          className="adn-selected"
          aria-label={config.copy.selectedLabel}
          data-component="AdnMediaSelectedOffer"
        >
          <p className="adn-selected__eyebrow">
            <Icon name="checkCircle" size={13} />
            {config.copy.selectedLabel}
          </p>
          <h3 className="adn-selected__title">{selectedOffer.title}</h3>
          <p className="adn-selected__description">{selectedOffer.description}</p>
          <p className="adn-selected__requirements">
            <strong>Requirements:</strong> {selectedOffer.requirements}
          </p>
          {selectedOffer.estimatedCompletion && (
            <p className="adn-selected__estimate">
              <Icon name="clock" size={12} />
              {selectedOffer.estimatedCompletion}
            </p>
          )}
          <p className="adn-selected__next">{config.copy.nextStep}</p>
        </section>
      )}

      <div className="adn-locker__list-head">
        <span>{config.copy.offerListLabel}</span>
        <span className="adn-locker__count">{offers.length}</span>
      </div>
      <AdnMediaOfferList
        offers={offers}
        selectedOfferId={selectedOfferId}
        onSelect={handleSelect}
        onOpen={onOpenOffer}
        config={config}
      />
      <AdnMediaVerification
        state={verification}
        offerTitle={selectedOffer?.title ?? null}
        config={config}
      />
    </div>
  );
}
