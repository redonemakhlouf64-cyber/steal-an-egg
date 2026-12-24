import {
  adBlueMediaConfig,
  safeHttpUrl,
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
  /** Real local artwork of the selected catalog reward, when available. */
  image?: string | null;
  /** Catalog tag of the selected reward, when available. */
  tag?: string | null;
  /** Category label for rewards or server detail for private servers. */
  detail?: string | null;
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
  const selectedCompleted = selectedOffer ? completedOfferIds?.has(selectedOffer.id) ?? false : false;
  const selectedUrl = selectedOffer ? safeHttpUrl(selectedOffer.actionUrl) : null;

  return (
    <div
      className="adn-locker"
      data-component="AdBlueMediaLocker"
      data-state="ready"
      data-context-kind={context.kind}
      data-roblox-user-id={context.robloxUserId}
    >
      <section
        className={`adn-selected${selectedOffer ? '' : ' adn-selected--empty'}${selectedCompleted ? ' is-completed' : ''}`}
        aria-label={copy.selectedLabel}
        data-component="AdBlueMediaSelectedOffer"
        data-state={selectedOffer ? (selectedCompleted ? 'completed' : 'selected') : 'empty'}
      >
        <div className="adn-selected__head">
          <p className="adn-selected__eyebrow">
            <Icon name={selectedCompleted ? 'checkCircle' : 'gift'} size={13} />
            {copy.selectedLabel}
          </p>
          {selectedCompleted && (
            <span className="adn-selected__status">
              <Icon name="checkCircle" size={12} />
              {copy.completedBadge}
            </span>
          )}
        </div>

        {selectedOffer ? (
          <>
            <h3 className="adn-selected__title">{selectedOffer.title}</h3>
            {selectedOffer.description && (
              <p className="adn-selected__description">{selectedOffer.description}</p>
            )}
            {!selectedCompleted && (
              <div className="adn-selected__action-row">
                {selectedUrl ? (
                  <a
                    className="adn-selected__open"
                    href={selectedUrl}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                    onClick={() => onOpenOffer?.(selectedOffer)}
                    aria-label={`${copy.openOfferLabel}: ${selectedOffer.title}`}
                  >
                    <span>{copy.openOfferLabel}</span>
                    <Icon name="external" size={15} />
                  </a>
                ) : (
                  <button type="button" className="adn-selected__open" disabled>
                    {copy.actionUnavailable}
                  </button>
                )}
                <p className="adn-selected__next">{copy.nextStep}</p>
              </div>
            )}
          </>
        ) : (
          <>
            <h3 className="adn-selected__title">{copy.selectedEmpty}</h3>
            <p className="adn-selected__description">{copy.selectedEmptyHint}</p>
          </>
        )}
      </section>

      <div className="adn-locker__list-head">
        <span>{copy.offerListLabel}</span>
        <span className="adn-locker__count" aria-label={`${offers.length} eligible offers`}>
          {offers.length}
        </span>
      </div>
      <AdBlueMediaOfferList
        offers={offers}
        selectedOfferId={selectedOfferId}
        completedOfferIds={completedOfferIds}
        onSelect={onSelectOffer}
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
      <p className="adn-locker__note">
        <Icon name="lock" size={12} />
        <span>{copy.note}</span>
      </p>
    </div>
  );
}
