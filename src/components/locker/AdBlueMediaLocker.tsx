import {
  adBlueMediaConfig,
  type AdBlueMediaConfig,
  type AdBlueMediaOffer,
  type AdBlueMediaVerificationState,
} from './AdBlueMediaConfig';
import { Icon } from '../ui/Icon';
import { AdBlueMediaOfferList } from './AdBlueMediaOfferList';
import { AdBlueMediaVerification } from './AdBlueMediaVerification';

export interface AdBlueMediaLockerContext {
  kind: 'reward' | 'server';
  name: string;
  /** Catalog slug for rewards, or server ID for private servers. */
  selectionId: string;
  username?: string;
  /** Real public Roblox user ID returned by the profile lookup, when available. */
  robloxUserId?: number;
  /** Real Roblox avatar thumbnail URL, when available. */
  avatarUrl?: string | null;
}

export interface AdBlueMediaLockerProps {
  context: AdBlueMediaLockerContext;
  /** Real eligible offers returned by our AdBlueMedia backend (already capped at four). */
  offers: AdBlueMediaOffer[];
  selectedOfferId: string | null;
  completedOfferIds?: ReadonlySet<string>;
  /** Authoritative verification state from the server-backed integration. */
  verification: AdBlueMediaVerificationState;
  verificationMessage?: string | null;
  onSelectOffer: (offer: AdBlueMediaOffer) => void;
  onOpenOffer?: (offer: AdBlueMediaOffer) => void;
  config?: AdBlueMediaConfig;
}

/**
 * AdBlueMediaLocker
 * -----------------
 * Provider offer list for the in-popup content locker. It renders only offers
 * fetched by our same-origin backend and never marks an offer complete because
 * a link was opened. Completion is displayed only when the backend has
 * correlated a real AdBlueMedia lead with this session, reward and offer.
 */
export function AdBlueMediaLocker({
  context,
  offers,
  selectedOfferId,
  completedOfferIds,
  verification,
  verificationMessage,
  onSelectOffer,
  onOpenOffer,
  config = adBlueMediaConfig,
}: AdBlueMediaLockerProps) {
  const { copy } = config;
  const selectedOffer = offers.find((offer) => offer.id === selectedOfferId) ?? null;

  return (
    <div
      className="adn-locker"
      data-component="AdBlueMediaLocker"
      data-state="ready"
      data-context-kind={context.kind}
      data-roblox-user-id={context.robloxUserId}
    >
      {selectedOffer && (
        <section
          className={`adn-selected${completedOfferIds?.has(selectedOffer.id) ? ' is-completed' : ''}`}
          aria-label={copy.selectedLabel}
          data-component="AdBlueMediaSelectedOffer"
        >
          <p className="adn-selected__eyebrow">
            <Icon
              name={completedOfferIds?.has(selectedOffer.id) ? 'checkCircle' : 'gift'}
              size={13}
            />
            {copy.selectedLabel}
          </p>
          <h3 className="adn-selected__title">{selectedOffer.title}</h3>
          {selectedOffer.description && (
            <p className="adn-selected__description">{selectedOffer.description}</p>
          )}
          <p className="adn-selected__next">{copy.nextStep}</p>
        </section>
      )}

      <div className="adn-locker__list-head">
        <span>{copy.offerListLabel}</span>
        <span className="adn-locker__count">{offers.length}</span>
      </div>
      <AdBlueMediaOfferList
        offers={offers}
        selectedOfferId={selectedOfferId}
        completedOfferIds={completedOfferIds}
        onSelect={onSelectOffer}
        onOpen={onOpenOffer}
        config={config}
      />
      {offers.length > 0 && (
        <AdBlueMediaVerification
          state={verification}
          offerTitle={selectedOffer?.title ?? null}
          message={verificationMessage}
          config={config}
        />
      )}
    </div>
  );
}
