import {
  adBlueMediaConfig,
  type AdBlueMediaConfig,
  type AdBlueMediaOffer,
  type AdBlueMediaVerificationState,
} from './AdBlueMediaConfig';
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
  /** Real seconds until the next scheduled verification check, when pending. */
  secondsToNextCheck?: number | null;
  verificationMessage?: string | null;
  onSelectOffer: (offer: AdBlueMediaOffer) => void;
  onOpenOffer?: (offer: AdBlueMediaOffer) => void;
  config?: AdBlueMediaConfig;
}

/**
 * AdBlueMediaLocker
 * -----------------
 * Compact provider offer list for the in-popup content locker. It renders only
 * offers fetched by our same-origin backend and never marks an offer complete
 * because a link was opened. Completion is displayed only when the backend has
 * correlated a real AdBlueMedia lead with this session, reward and offer.
 */
export function AdBlueMediaLocker({
  context,
  offers,
  selectedOfferId,
  completedOfferIds,
  verification,
  secondsToNextCheck,
  verificationMessage,
  onSelectOffer,
  onOpenOffer,
  config = adBlueMediaConfig,
}: AdBlueMediaLockerProps) {
  return (
    <div
      className="adn-locker"
      data-component="AdBlueMediaLocker"
      data-state="ready"
      data-context-kind={context.kind}
      data-roblox-user-id={context.robloxUserId}
    >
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
          secondsToNextCheck={secondsToNextCheck}
          message={verificationMessage}
          config={config}
        />
      )}
    </div>
  );
}
