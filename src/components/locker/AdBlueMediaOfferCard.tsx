import { useEffect, useId, useState } from 'react';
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
  /** Fired when the visitor opens the real provider link for this offer. */
  onOpen?: (offer: AdBlueMediaOffer) => void;
  config?: AdBlueMediaConfig;
}

/**
 * One compact horizontal real AdBlueMedia offer row: the provider-supplied
 * `network_icon` artwork (through our same-origin proxy) or a clean built-in
 * fallback, provider title/description, and one compact action (Select, or
 * Open once selected). Renders only provider-supplied `anchor`, `conversion`,
 * `network_icon` and a safe `url`; opening never marks completion by itself.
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
  const [iconFailed, setIconFailed] = useState(false);
  const actionUrl = safeHttpUrl(offer.actionUrl);
  const { copy } = config;
  const iconUrl = offer.iconUrl;

  useEffect(() => {
    setIconFailed(false);
  }, [iconUrl]);

  return (
    <article
      className={`adn-offer${selected ? ' is-selected' : ''}${completed ? ' is-completed' : ''}`}
      aria-labelledby={titleId}
      data-component="AdBlueMediaOfferCard"
      data-offer-id={offer.id}
      data-selected={selected ? 'true' : 'false'}
      data-completed={completed ? 'true' : 'false'}
      data-offer-artwork={iconUrl && !iconFailed ? 'provider' : 'fallback'}
    >
      <span className="adn-offer__media" aria-hidden="true">
        {iconUrl && !iconFailed ? (
          <img
            className="adn-offer__icon"
            src={iconUrl}
            alt=""
            width={36}
            height={36}
            loading="lazy"
            decoding="async"
            draggable={false}
            referrerPolicy="no-referrer"
            onError={() => setIconFailed(true)}
          />
        ) : (
          <span className="adn-offer__media-fallback">
            <Icon name={completed ? 'checkCircle' : 'gift'} size={18} />
          </span>
        )}
      </span>

      <div className="adn-offer__body">
        <div className="adn-offer__heading">
          <h4 className="adn-offer__title" id={titleId}>
            {offer.title}
          </h4>
          {selected && !completed && (
            <span className="adn-offer__selected-mark" aria-hidden="true">
              <Icon name="check" size={11} />
            </span>
          )}
        </div>
        {offer.description && <p className="adn-offer__description">{offer.description}</p>}
      </div>

      <div className="adn-offer__tail">
        {completed ? (
          <span className="adn-offer__done">
            <Icon name="checkCircle" size={13} />
            <span>{copy.completedBadge}</span>
          </span>
        ) : selected ? (
          actionUrl ? (
            <a
              className="adn-offer__open"
              href={actionUrl}
              target="_blank"
              rel="noopener noreferrer sponsored"
              onClick={() => onOpen?.(offer)}
              aria-label={`${copy.openOfferLabel}: ${offer.title}`}
            >
              <span>{copy.openAction}</span>
              <Icon name="external" size={12} />
            </a>
          ) : (
            <button
              type="button"
              className="adn-offer__action adn-offer__action--disabled"
              disabled
              aria-label={copy.actionUnavailable}
            >
              {copy.unavailableAction}
            </button>
          )
        ) : (
          <button
            type="button"
            className="adn-offer__action"
            onClick={() => onSelect(offer)}
            aria-label={`${copy.selectLabel}: ${offer.title}`}
          >
            <span>{copy.selectAction}</span>
          </button>
        )}
      </div>
    </article>
  );
}
