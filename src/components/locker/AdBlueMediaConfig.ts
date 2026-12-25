/**
 * AdBlueMedia Content Locker configuration (single source of truth)
 * ---------------------------------------------------------------
 * Provider: AdBlueMedia (formerly CPABuild).
 *
 * The browser never talks to AdBlueMedia directly and never receives the
 * Offers API key. It calls our same-origin Netlify Functions:
 *   POST /api/adbluemedia/offers  -> fetch eligible offers + signed session
 *   POST /api/adbluemedia/verify  -> poll AdBlueMedia lead completion
 *
 * Server-side values (never in this file or in client bundles):
 *   ADBLUEMEDIA_PUBLISHER_ID   numeric publisher user_id from the dashboard
 *   ADBLUEMEDIA_API_KEY        32-character Offers API key from the dashboard
 *
 * Offer data shown in the locker comes only from AdBlueMedia's feed response
 * fields (`anchor`, `url`, `conversion` and provider artwork `network_icon`,
 * proxied by our same-origin icon function). No offers, descriptions, icons
 * or completion states are fabricated client-side.
 */

export type AdBlueMediaIntegrationState = 'ready' | 'configuration_missing';

export type AdBlueMediaVerificationState =
  | 'idle'
  | 'awaiting_completion'
  | 'pending'
  | 'completed'
  | 'failed';

/** One normalized offer returned by our same-origin AdBlueMedia function. */
export interface AdBlueMediaOffer {
  /** Opaque server-issued identifier for selection state. */
  id: string;
  /** Exact `anchor` value returned by the provider. */
  title: string;
  /** Exact `conversion` value returned by the provider (may be empty). */
  description: string;
  /** Provider `url` value, validated as an http(s) URL. */
  actionUrl: string | null;
  /**
   * Same-origin signed proxy path for the exact provider `network_icon`
   * artwork, or null when the provider supplied no safe image URL.
   */
  iconUrl: string | null;
  /** Signed short-lived token binding this offer to the visit session. */
  verificationToken: string;
}

export interface AdBlueMediaIdentifierRef {
  /** Name of the server-side environment variable (value never in source). */
  envVar: string;
  /** Verified meaning from the supplied AdBlueMedia API information. */
  role: string;
  /** AdBlueMedia credentials always stay server-side. */
  clientSafe: false;
}

export interface AdBlueMediaOfficialDocumentation {
  offersApiUrl: string;
  verificationApiUrl: string;
  integrationMethod: string;
  /** Official documentation: check leads every 15 seconds. */
  verificationPollIntervalMs: number;
  /** True only once a real lead response has confirmed the field mapping. */
  leadMappingVerified: boolean;
}

export interface AdBlueMediaLayoutConfig {
  hidden: boolean;
  position: 'inline' | 'sticky' | 'overlay';
  width: string;
  height: string;
}

export interface AdBlueMediaCopy {
  regionLabel: string;
  loadingTitle: string;
  loadingMessage: string;
  loadingStatus: string;
  offerListLabel: string;
  selectLabel: string;
  selectAction: string;
  openOfferLabel: string;
  openAction: string;
  actionUnavailable: string;
  unavailableAction: string;
  noOffers: string;
  verificationIdleTitle: string;
  verificationCheckingTitle: string;
  verificationCompletedTitle: string;
  verificationFailedTitle: string;
  idleVerification: string;
  awaitingVerification: string;
  pendingVerification: string;
  completedVerification: string;
  failedVerification: string;
  completedBadge: string;
  retryLabel: string;
  configurationMissingTitle: string;
  configurationMissingMessage: string;
  unavailableTitle: string;
  unavailableMessage: string;
  verificationMessage: string;
  verificationUnavailableMessage: string;
  pollAgainMessage: string;
  sessionExpiredMessage: string;
}

export interface AdBlueMediaConfig {
  provider: 'adbluemedia';
  layout: AdBlueMediaLayoutConfig;
  identifiers: {
    publisherId: AdBlueMediaIdentifierRef;
    apiKey: AdBlueMediaIdentifierRef;
  };
  officialDocumentation: AdBlueMediaOfficialDocumentation;
  copy: AdBlueMediaCopy;
}

export const adBlueMediaConfig: AdBlueMediaConfig = {
  provider: 'adbluemedia',
  layout: {
    hidden: false,
    position: 'inline',
    width: '100%',
    height: '0px',
  },
  identifiers: {
    publisherId: {
      envVar: 'ADBLUEMEDIA_PUBLISHER_ID',
      role: 'Numeric publisher user_id used with the Offers API',
      clientSafe: false,
    },
    apiKey: {
      envVar: 'ADBLUEMEDIA_API_KEY',
      role: 'Offers API key (kept server-side only)',
      clientSafe: false,
    },
  },
  officialDocumentation: {
    // Same-origin Netlify Functions. The direct provider URLs live only in
    // server code (netlify/lib/adbluemedia.ts) and are never sent to browsers.
    offersApiUrl: '/api/adbluemedia/offers',
    verificationApiUrl: '/api/adbluemedia/verify',
    integrationMethod: 'adbluemedia-offers-feed-v1',
    verificationPollIntervalMs: 15000,
    leadMappingVerified: false,
  },
  copy: {
    regionLabel: 'AdBlueMedia verification',
    loadingTitle: 'Loading offers…',
    loadingMessage: 'Fetching current offers for this visit.',
    loadingStatus: 'Loading AdBlueMedia offers',
    offerListLabel: 'Eligible offers',
    selectLabel: 'Select Offer',
    selectAction: 'Select',
    openOfferLabel: 'Open Offer',
    openAction: 'Open',
    actionUnavailable: 'Offer link unavailable',
    unavailableAction: 'Unavailable',
    noOffers: 'No eligible AdBlueMedia offers are available right now. Please try again later.',
    verificationIdleTitle: 'Awaiting offer',
    verificationCheckingTitle: 'Checking completion',
    verificationCompletedTitle: 'Completion confirmed',
    verificationFailedTitle: 'Not confirmed',
    idleVerification: 'Select an offer and open it to start completion checks.',
    awaitingVerification: 'Offer opened. Waiting for AdBlueMedia to confirm completion.',
    pendingVerification: 'AdBlueMedia has not confirmed completion yet.',
    completedVerification: 'AdBlueMedia confirmed completion for this visit.',
    failedVerification: 'AdBlueMedia did not confirm completion. Please review the offer requirements.',
    completedBadge: 'Completed',
    retryLabel: 'Try again',
    configurationMissingTitle: 'AdBlueMedia locker not configured',
    configurationMissingMessage:
      'The server-side AdBlueMedia publisher settings are missing. No offers are loaded and nothing is marked complete.',
    unavailableTitle: 'AdBlueMedia is temporarily unavailable',
    unavailableMessage: 'Eligible offers could not be loaded right now. Nothing has been marked complete. Please try again.',
    verificationMessage: 'Verification could not be checked right now. Retrying automatically.',
    verificationUnavailableMessage:
      'Completion confirmation is not enabled yet because AdBlueMedia lead correlation has not been verified.',
    pollAgainMessage: 'Waiting for AdBlueMedia to confirm completion…',
    sessionExpiredMessage: 'This verification session expired. Reopen the locker to start a fresh check.',
  },
};

/**
 * The adapter knows the official endpoints, so the integration is ready to
 * call our server-side functions. Runtime configuration (Publisher ID and API
 * key) is still validated by the functions; missing values fail closed there.
 */
export function getAdBlueMediaIntegrationState(
  config: AdBlueMediaConfig = adBlueMediaConfig,
): AdBlueMediaIntegrationState {
  const { offersApiUrl, verificationApiUrl } = config.officialDocumentation;
  if (!offersApiUrl || !verificationApiUrl) return 'configuration_missing';
  return 'ready';
}

/** Allows only http(s) URLs supplied by the provider; blocks javascript:/data:. */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}
