import { adnMediaConfig, type AdnMediaConfig, type AdnMediaOffer } from './AdnMediaConfig';
import { AdnMediaOfferCard } from './AdnMediaOfferCard';

export interface AdnMediaOfferListProps {
  offers: AdnMediaOffer[];
  selectedOfferId: string | null;
  onSelect: (offer: AdnMediaOffer) => void;
  onOpen?: (offer: AdnMediaOffer) => void;
  config?: AdnMediaConfig;
}

/**
 * Grid of eligible provider offers. It renders exactly the offers passed in:
 * four eligible offers appear together when four are supplied, and fewer are
 * shown without any filler cards. The list scrolls independently inside the
 * locker so the popup never exceeds the viewport.
 */
export function AdnMediaOfferList({
  offers,
  selectedOfferId,
  onSelect,
  onOpen,
  config = adnMediaConfig,
}: AdnMediaOfferListProps) {
  if (offers.length === 0) {
    return <p className="adn-offer-list__empty">{config.copy.noOffers}</p>;
  }

  return (
    <div className="adn-offer-list" role="list" aria-label={config.copy.offerListLabel}>
      {offers.map((offer) => (
        <div className="adn-offer-list__item" role="listitem" key={offer.id}>
          <AdnMediaOfferCard
            offer={offer}
            selected={selectedOfferId === offer.id}
            onSelect={onSelect}
            onOpen={onOpen}
            copy={config.copy}
          />
        </div>
      ))}
    </div>
  );
}
