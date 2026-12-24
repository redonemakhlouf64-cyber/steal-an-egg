/**
 * AdnMedia integration configuration (single source of truth)
 * -----------------------------------------------------------
 * STATUS: DOCUMENTATION REQUIRED — NO LIVE ADNMEDIA CALLS ARE MADE.
 *
 * Two identifiers were supplied privately by the site owner:
 *   - ADNMEDIA_IDENTIFIER_1 (20 hex characters)
 *   - ADNMEDIA_IDENTIFIER_2 (32 hex characters)
 *
 * Their exact roles (for example public site/locker ID vs. private API
 * credential) could not be verified: no official AdnMedia content-locker
 * documentation, SDK or embed snippet could be located. They are therefore
 * NOT stored in this repository and NOT exposed to client JavaScript. Only
 * the names of the server-side environment variables are referenced here.
 *
 * Until official documentation is provided, every value below that would
 * describe a provider endpoint, field mapping or verification mechanism is
 * intentionally `null`, and `getAdnMediaIntegrationState()` returns
 * 'documentation_required'. No offers are fetched or rendered from this
 * configuration, and no verification result can be produced.
 *
 * To complete the integration later, fill ONLY values confirmed by the
 * official AdnMedia documentation:
 *   1. `officialDocumentation.docsUrl`
 *   2. `officialDocumentation.integrationMethod`
 *   3. `officialDocumentation.lockerScriptUrl` / `offersApiUrl` (if supported)
 *   4. `officialDocumentation.verificationCallbackSupported` and signature scheme
 *   5. Map the two identifiers to their verified roles.
 * Then implement the provider adapter inside AdnMediaLocker.tsx (and a
 * server-side function for any secret-bearing call or callback) and add the
 * authorized provider domains to the CSP in netlify.toml.
 */

export type AdnMediaIntegrationState = 'documentation_required' | 'configuration_missing' | 'ready';

export type AdnMediaVerificationState =
  | 'idle'
  | 'awaiting_completion'
  | 'pending'
  | 'completed'
  | 'failed';

/**
 * UI model for a single eligible offer. A future AdnMedia adapter must map
 * the official provider response into this shape without inventing values.
 */
export interface AdnMediaOffer {
  id: string;
  title: string;
  /** Provider-supplied image URL, if any. */
  imageUrl?: string | null;
  /** Provider-supplied icon URL, if any. */
  iconUrl?: string | null;
  description: string;
  requirements: string;
  /** Provider-supplied completion estimate, if any. */
  estimatedCompletion?: string | null;
  /** Official provider action / tracking link for this offer. */
  actionUrl?: string | null;
}

export interface AdnMediaIdentifierRef {
  /** Name of the server-side environment variable (value never in source). */
  envVar: string;
  /** Verified meaning from official documentation; null until confirmed. */
  role: string | null;
  /** Whether the identifier is safe to expose to browser code; null until confirmed. */
  clientSafe: boolean | null;
}

export interface AdnMediaOfficialDocumentation {
  docsUrl: string | null;
  integrationMethod: string | null;
  lockerScriptUrl: string | null;
  offersApiUrl: string | null;
  verificationCallbackSupported: boolean | null;
  verificationSignatureScheme: string | null;
}

export interface AdnMediaLayoutConfig {
  hidden: boolean;
  position: 'inline' | 'sticky' | 'overlay';
  width: string;
  height: string;
}

export interface AdnMediaCopy {
  regionLabel: string;
  eyebrow: string;
  title: string;
  message: string;
  statusLabel: string;
  note: string;
  missingLabel: string;
  missingItems: string[];
  offerListLabel: string;
  selectedLabel: string;
  selectLabel: string;
  openOfferLabel: string;
  actionUnavailable: string;
  noOffers: string;
  nextStep: string;
  idleVerification: string;
  awaitingVerification: string;
  pendingVerification: string;
  completedVerification: string;
  failedVerification: string;
}

export interface AdnMediaConfig {
  provider: 'adnmedia';
  layout: AdnMediaLayoutConfig;
  identifiers: {
    identifier1: AdnMediaIdentifierRef;
    identifier2: AdnMediaIdentifierRef;
  };
  officialDocumentation: AdnMediaOfficialDocumentation;
  copy: AdnMediaCopy;
}

export const adnMediaConfig: AdnMediaConfig = {
  provider: 'adnmedia',
  layout: {
    hidden: false,
    position: 'inline',
    width: '100%',
    height: '0px',
  },
  identifiers: {
    identifier1: { envVar: 'ADNMEDIA_IDENTIFIER_1', role: null, clientSafe: null },
    identifier2: { envVar: 'ADNMEDIA_IDENTIFIER_2', role: null, clientSafe: null },
  },
  officialDocumentation: {
    docsUrl: null,
    integrationMethod: null,
    lockerScriptUrl: null,
    offersApiUrl: null,
    verificationCallbackSupported: null,
    verificationSignatureScheme: null,
  },
  copy: {
    regionLabel: 'AdnMedia verification',
    eyebrow: 'AdnMedia Content Locker',
    title: 'Verification not configured',
    message:
      'Official AdnMedia integration documentation and field definitions are still required. No offers are loaded and nothing has been verified, unlocked or delivered.',
    statusLabel: 'AdnMedia not connected',
    note: 'Your username stays in this popup only. No password, PIN or verification code is collected.',
    missingLabel: 'Required before going live',
    missingItems: [
      'Official AdnMedia content-locker documentation and embed/integration method',
      'Verified meaning and allowed exposure of each supplied identifier',
      'Authorized offer source, offer field mapping and official action/tracking links',
      'Authoritative completion callback / server-side postback details and signature validation',
    ],
    offerListLabel: 'Available offers',
    selectedLabel: 'Selected offer',
    selectLabel: 'Select offer',
    openOfferLabel: 'Open official offer',
    actionUnavailable: 'Offer link unavailable',
    noOffers: 'No eligible AdnMedia offers are available.',
    nextStep:
      'Next step: open the official offer in a new tab and complete its requirements. Verification is confirmed only by AdnMedia.',
    idleVerification: 'Offers are not marked complete until AdnMedia confirms completion.',
    awaitingVerification: 'Offer opened. Waiting for AdnMedia to confirm completion — do not close the locker until you finish.',
    pendingVerification: 'AdnMedia has not confirmed completion yet. Pending verification.',
    completedVerification: 'AdnMedia confirmed completion of the selected offer.',
    failedVerification: 'AdnMedia did not confirm completion. Please review the offer requirements and try again.',
  },
};

/**
 * Only returns 'ready' when official documentation metadata has been filled
 * in by an authorized integrator. The default config always returns
 * 'documentation_required', so the UI fails closed.
 */
export function getAdnMediaIntegrationState(config: AdnMediaConfig = adnMediaConfig): AdnMediaIntegrationState {
  if (!config.officialDocumentation.docsUrl) return 'documentation_required';
  const required = [
    config.officialDocumentation.integrationMethod,
    config.officialDocumentation.lockerScriptUrl ?? config.officialDocumentation.offersApiUrl,
  ];
  if (required.some((value) => !value)) return 'configuration_missing';
  return 'ready';
}

/** Allows only http(s) URLs supplied by a provider; blocks javascript: and data: URLs. */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}
