import { useId } from 'react';
import { adnMediaConfig, safeHttpUrl, type AdnMediaCopy, type AdnMediaOffer } from './AdnMediaConfig';
import { Icon } from '../ui/Icon';

export interface AdnMediaOfferCardProps {
  offer: AdnMediaOffer;
  selected: boolean;
  onSelect: (offer: AdnMediaOffer) => void;
  onOpen?: (offer: AdnMediaOffer) => void;
  copy?: Pick<
    AdnMediaCopy,
    'selectLabel' | 'openOfferLabel' | 'actionUnavailable' | 'nextStep'
  >;
}

/**
 * One provider offer. Renders only values supplied through the `offer` prop;
 * it never creates placeholder offers or marks anything complete.
 */
export function AdnMediaOfferCard({
  offer,
  selected,
  onSelect,
  onOpen,
  copy = adnMediaConfig.copy,
}: AdnMediaOfferCardProps) {
  const titleId = useId();
  const actionUrl = safeHttpUrl(offer.actionUrl);
  const mediaUrl = safeHttpUrl(offer.iconUrl) ?? safeHttpUrl(offer.imageUrl);

  return (
    <article
      className={`adn-offer${selected ? ' is-selected' : ''}`}
      aria-labelledby={titleId}
      data-offer-id={offer.id}
      data-selected={selected ? 'true' : 'false'}
    >
      <div className="adn-offer__head">
        {mediaUrl ? (
          <img
            className="adn-offer__media"
            src={mediaUrl}
            alt=""
            width={36}
            height={36}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="adn-offer__media adn-offer__media--fallback" aria-hidden="true">
            <Icon name="gift" size={18} />
          </span>
        )}
        <div className="adn-offer__heading">
          <h4 className="adn-offer__title" id={titleId}>
            {offer.title}
          </h4>
          {selected && <span className="adn-offer__badge">Selected</span>}
        </div>
      </div>

      <p className="adn-offer__description">{offer.description}</p>
      <p className="adn-offer__requirements">
        <strong>Requirements:</strong> {offer.requirements}
      </p>
      {offer.estimatedCompletion && (
        <p className="adn-offer__estimate">
          <Icon name="clock" size={12} />
          <span>{offer.estimatedCompletion}</span>
        </p>
      )}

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
