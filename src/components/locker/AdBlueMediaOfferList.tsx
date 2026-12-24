import {
  adBlueMediaConfig,
  type AdBlueMediaConfig,
  type AdBlueMediaOffer,
} from './AdBlueMediaConfig';
import { AdBlueMediaOfferCard } from './AdBlueMediaOfferCard';

export interface AdBlueMediaOfferListProps {
  offers: AdBlueMediaOffer[];
  selectedOfferId: string | null;
  completedOfferIds?: ReadonlySet<string>;
  onSelect: (offer: AdBlueMediaOffer) => void;
  onOpen?: (offer: AdBlueMediaOffer) => void;
  config?: AdBlueMediaConfig;
}

/**
 * Grid of eligible provider offers. The locker supplies at most four offers;
 * fewer are shown without filler cards. The list scrolls independently inside
 * the popup so the modal never exceeds the viewport.
 */
export function AdBlueMediaOfferList({
  offers,
  selectedOfferId,
  completedOfferIds,
  onSelect,
  onOpen,
  config = adBlueMediaConfig,
}: AdBlueMediaOfferListProps) {
  if (offers.length === 0) {
    return <p className="adn-offer-list__empty">{config.copy.noOffers}</p>;
  }

  return (
    <div className="adn-offer-list" role="list" aria-label={config.copy.offerListLabel}>
      {offers.map((offer) => (
        <div className="adn-offer-list__item" role="listitem" key={offer.id}>
          <AdBlueMediaOfferCard
            offer={offer}
            selected={selectedOfferId === offer.id}
            completed={completedOfferIds?.has(offer.id) ?? false}
            onSelect={onSelect}
            onOpen={onOpen}
            config={config}
          />
        </div>
      ))}
    </div>
  );
}
