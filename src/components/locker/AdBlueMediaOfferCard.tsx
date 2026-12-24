import { useId } from 'react';
import {
  adBlueMediaConfig,
  type AdBlueMediaConfig,
  type AdBlueMediaOffer,
} from './AdBlueMediaConfig';
import { Icon } from '../ui/Icon';

export interface AdBlueMediaOfferCardProps {
  offer: AdBlueMediaOffer;
  selected: boolean;
  completed?: boolean;
  /** 1-based display position in the current provider response. */
  index?: number;
  onSelect: (offer: AdBlueMediaOffer) => void;
  config?: AdBlueMediaConfig;
}

/**
 * One real AdBlueMedia offer. Renders only the provider-supplied `anchor`,
 * `conversion` and safe `url`. Selecting a card only records the selection;
 * the Open Offer link lives in the Selected Offer panel and never marks the
 * offer complete by itself.
 */
export function AdBlueMediaOfferCard({
  offer,
  selected,
  completed = false,
  index,
  onSelect,
  config = adBlueMediaConfig,
}: AdBlueMediaOfferCardProps) {
  const titleId = useId();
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
      <div className="adn-offer__top">
        <span className="adn-offer__media adn-offer__media--fallback" aria-hidden="true">
          <Icon name={completed ? 'checkCircle' : 'gift'} size={18} />
        </span>
        {typeof index === 'number' && (
          <span className="adn-offer__index" aria-hidden="true">
            {String(index).padStart(2, '0')}
          </span>
        )}
      </div>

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
          selected && (
            <span className="adn-offer__badge">
              <Icon name="check" size={11} />
              {copy.selectedBadge}
            </span>
          )
        )}
      </div>

      {offer.description && <p className="adn-offer__description">{offer.description}</p>}

      {completed ? (
        <span className="adn-offer__state adn-offer__state--completed">
          <Icon name="checkCircle" size={14} />
          {copy.completedBadge}
        </span>
      ) : selected ? (
        <span className="adn-offer__state adn-offer__state--selected">
          <Icon name="check" size={14} />
          {copy.selectedBadge}
        </span>
      ) : (
        <button
          type="button"
          className="adn-offer__action"
          onClick={() => onSelect(offer)}
          aria-label={`${copy.selectLabel}: ${offer.title}`}
        >
          <span>{copy.selectLabel}</span>
          <Icon name="arrowRight" size={14} />
        </button>
      )}
    </article>
  );
}
