import {
  adBlueMediaConfig,
  type AdBlueMediaConfig,
  type AdBlueMediaOffer,
} from './AdBlueMediaConfig';
import { AdBlueMediaOfferCard } from './AdBlueMediaOfferCard';
import { Icon } from '../ui/Icon';

export interface AdBlueMediaOfferListProps {
  offers: AdBlueMediaOffer[];
  selectedOfferId: string | null;
  completedOfferIds?: ReadonlySet<string>;
  onSelect: (offer: AdBlueMediaOffer) => void;
  config?: AdBlueMediaConfig;
}

/**
 * Grid of eligible provider offers. The locker supplies at most four offers;
 * fewer are shown without filler cards. Titles and descriptions come only
 * from the real AdBlueMedia feed response.
 */
export function AdBlueMediaOfferList({
  offers,
  selectedOfferId,
  completedOfferIds,
  onSelect,
  config = adBlueMediaConfig,
}: AdBlueMediaOfferListProps) {
  if (offers.length === 0) {
    return (
      <div className="adn-offer-list__empty" data-component="AdBlueMediaEmptyState">
        <span className="adn-offer-list__empty-icon" aria-hidden="true">
          <Icon name="gift" size={22} />
        </span>
        <p>{config.copy.noOffers}</p>
      </div>
    );
  }

  return (
    <div className="adn-offer-list" role="list" aria-label={config.copy.offerListLabel}>
      {offers.map((offer, index) => (
        <div className="adn-offer-list__item" role="listitem" key={offer.id}>
          <AdBlueMediaOfferCard
            offer={offer}
            index={index + 1}
            selected={selectedOfferId === offer.id}
            completed={completedOfferIds?.has(offer.id) ?? false}
            onSelect={onSelect}
            config={config}
          />
        </div>
      ))}
    </div>
  );
}
