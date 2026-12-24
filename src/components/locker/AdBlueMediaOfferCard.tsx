import { useId } from 'react';
import {
  adBlueMediaConfig,
  safeHttpUrl,
  type AdBlueMediaConfig,
  type AdBlueMediaOffer,
} from './AdBlueMediaConfig';
import { Icon } from '../ui/Icon';

export interface AdBlueMediaOfferCardProps {
  offer: AdBlueMediaOffer;
  selected: boolean;
  completed?: boolean;
  onSelect: (offer: AdBlueMediaOffer) => void;
  onOpen?: (offer: AdBlueMediaOffer) => void;
  config?: AdBlueMediaConfig;
}

/**
 * One real AdBlueMedia offer. Renders only the provider-supplied `anchor`,
 * `conversion` and safe `url`. It never creates offers, descriptions or
 * completion state on its own.
 */
export function AdBlueMediaOfferCard({
  offer,
  selected,
  completed = false,
  onSelect,
  onOpen,
  config = adBlueMediaConfig,
}: AdBlueMediaOfferCardProps) {
  const titleId = useId();
  const actionUrl = safeHttpUrl(offer.actionUrl);
  const { copy } = config;

  return (
    <article
      className={`adn-offer${selected ? ' is-selected' : ''}${completed ? ' is-completed' : ''}`}
      aria-labelledby={titleId}
      data-component="AdBlueMediaOfferCard"
      data-offer-id={offer.id}
      data-selected={selected ? 'true' : 'false'}
      data-completed={completed ? 'true' : 'false'}
    >
      <div className="adn-offer__head">
        <span className="adn-offer__media adn-offer__media--fallback" aria-hidden="true">
          <Icon name="gift" size={18} />
        </span>
        <div className="adn-offer__heading">
          <h4 className="adn-offer__title" id={titleId}>
            {offer.title}
          </h4>
          {completed ? (
            <span className="adn-offer__badge adn-offer__badge--completed">
              <Icon name="checkCircle" size={11} />
              {copy.completedBadge}
            </span>
          ) : (
            selected && <span className="adn-offer__badge">{copy.selectedLabel}</span>
          )}
        </div>
      </div>

      {offer.description && <p className="adn-offer__description">{offer.description}</p>}

      {selected ? (
        actionUrl ? (
          <a
            className="adn-offer__action adn-offer__action--primary"
            href={actionUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            onClick={() => onOpen?.(offer)}
            aria-label={`${copy.openOfferLabel}: ${offer.title}`}
          >
            <span>{copy.openOfferLabel}</span>
            <Icon name="external" size={13} />
          </a>
        ) : (
          <button type="button" className="adn-offer__action" disabled>
            {copy.actionUnavailable}
          </button>
        )
      ) : (
        <button
          type="button"
          className="adn-offer__action"
          onClick={() => onSelect(offer)}
          aria-label={`${copy.selectLabel}: ${offer.title}`}
        >
          {copy.selectLabel}
        </button>
      )}
    </article>
  );
}
