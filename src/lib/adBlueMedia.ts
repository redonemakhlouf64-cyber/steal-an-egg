/**
 * AdBlueMedia client adapter.
 *
 * All requests go to our same-origin Netlify Functions. The Offers API key
 * never reaches this module or the browser. The functions return only
 * normalized offers and strict, signed session/offer tokens.
 */

import type { AdBlueMediaOffer, AdBlueMediaVerificationState } from '../components/locker/AdBlueMediaConfig';

export type AdBlueMediaErrorCode =
  | 'configuration_missing'
  | 'invalid_request'
  | 'invalid_session'
  | 'rate_limited'
  | 'provider_unavailable'
  | 'provider_auth_failed'
  | 'verification_unavailable'
  | 'invalid_response'
  | 'network_error';

export class AdBlueMediaError extends Error {
  readonly code: AdBlueMediaErrorCode;
  readonly missing: string[];
  readonly retryAfterSeconds: number | null;

  constructor(
    code: AdBlueMediaErrorCode,
    message: string,
    options: { missing?: string[]; retryAfterSeconds?: number | null; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = 'AdBlueMediaError';
    this.code = code;
    this.missing = options.missing ?? [];
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
  }
}

export interface AdBlueMediaOffersResult {
  sessionToken: string;
  expiresAt: string;
  offers: AdBlueMediaOffer[];
  fetchedAt: string;
}

export interface AdBlueMediaVerifyResult {
  status: Extract<AdBlueMediaVerificationState, 'pending' | 'completed'>;
  confirmedAt: string | null;
  offerId: string | null;
}

export interface AdBlueMediaOffersInput {
  username: string;
  robloxUserId: number;
  selection: { kind: 'reward' | 'server'; id: string };
}

export interface AdBlueMediaVerifyInput {
  sessionToken: string;
  offerToken: string;
}

const OFFERS_ENDPOINT = '/api/adbluemedia/offers';
const VERIFY_ENDPOINT = '/api/adbluemedia/verify';
const ICON_PROXY_PATTERN = /^\/api\/adbluemedia\/icon\?t=[A-Za-z0-9_.-]+$/;
const REQUEST_TIMEOUT_MS = 15000;

const ERROR_CODES: ReadonlySet<string> = new Set([
  'configuration_missing',
  'invalid_request',
  'invalid_session',
  'rate_limited',
  'provider_unavailable',
  'provider_auth_failed',
  'verification_unavailable',
  'invalid_response',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function safeOfferUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Only accepts our signed same-origin artwork proxy path. */
function safeIconProxyUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 4096) return null;
  return ICON_PROXY_PATTERN.test(value) ? value : null;
}

function parseErrorEnvelope(payload: unknown, status: number): AdBlueMediaError {
  let code: AdBlueMediaErrorCode = 'provider_unavailable';
  let message = 'AdBlueMedia is temporarily unavailable.';
  let missing: string[] = [];
  let retryAfterSeconds: number | null = null;

  if (isRecord(payload) && isRecord(payload.error)) {
    const rawCode = payload.error.code;
    if (typeof rawCode === 'string' && ERROR_CODES.has(rawCode)) code = rawCode as AdBlueMediaErrorCode;
    if (typeof payload.error.message === 'string' && payload.error.message.length > 0) {
      message = payload.error.message;
    }
    if (Array.isArray(payload.error.missing)) {
      missing = payload.error.missing.filter((item): item is string => typeof item === 'string');
    }
    if (typeof payload.error.retryAfterSeconds === 'number' && payload.error.retryAfterSeconds > 0) {
      retryAfterSeconds = payload.error.retryAfterSeconds;
    }
  } else if (status === 429) {
    code = 'rate_limited';
    message = 'Too many requests. Please wait a moment and try again.';
  }
  return new AdBlueMediaError(code, message, { missing, retryAfterSeconds });
}

async function requestJson(
  endpoint: string,
  body: unknown,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }

  let response: Response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    throw new AdBlueMediaError('network_error', 'Could not reach the AdBlueMedia locker service.', { cause: error });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) throw parseErrorEnvelope(payload, response.status);
  if (!isRecord(payload) || payload.ok !== true) {
    throw new AdBlueMediaError('invalid_response', 'The AdBlueMedia locker service returned an unexpected response.');
  }
  return payload;
}

/** Fetches real eligible offers and a signed visit session from our function. */
export async function fetchAdBlueMediaOffers(
  input: AdBlueMediaOffersInput,
  options: { fetchImpl?: typeof fetch; signal?: AbortSignal } = {},
): Promise<AdBlueMediaOffersResult> {
  const payload = await requestJson(OFFERS_ENDPOINT, input, options.fetchImpl ?? fetch, options.signal);
  if (!isRecord(payload)) {
    throw new AdBlueMediaError('invalid_response', 'The AdBlueMedia offers response was invalid.');
  }
  const { sessionToken, expiresAt, offers, fetchedAt } = payload;
  if (
    typeof sessionToken !== 'string' ||
    sessionToken.length < 20 ||
    typeof expiresAt !== 'string' ||
    Number.isNaN(Date.parse(expiresAt)) ||
    typeof fetchedAt !== 'string' ||
    !Array.isArray(offers)
  ) {
    throw new AdBlueMediaError('invalid_response', 'The AdBlueMedia offers response was incomplete.');
  }

  const normalized: AdBlueMediaOffer[] = [];
  for (const raw of offers) {
    if (!isRecord(raw)) continue;
    if (typeof raw.id !== 'string' || raw.id.length === 0) continue;
    if (typeof raw.title !== 'string' || raw.title.trim() === '') continue;
    if (typeof raw.description !== 'string') continue;
    if (typeof raw.verificationToken !== 'string' || raw.verificationToken.length < 20) continue;
    const actionUrl = safeOfferUrl(raw.actionUrl);
    if (!actionUrl) continue;
    normalized.push({
      id: raw.id,
      title: raw.title,
      description: raw.description,
      actionUrl,
      iconUrl: safeIconProxyUrl(raw.iconUrl),
      verificationToken: raw.verificationToken,
    });
  }

  return { sessionToken, expiresAt, offers: normalized, fetchedAt };
}

/** Asks our function to check AdBlueMedia for a verified completion. */
export async function verifyAdBlueMediaCompletion(
  input: AdBlueMediaVerifyInput,
  options: { fetchImpl?: typeof fetch; signal?: AbortSignal } = {},
): Promise<AdBlueMediaVerifyResult> {
  const payload = await requestJson(VERIFY_ENDPOINT, input, options.fetchImpl ?? fetch, options.signal);
  if (!isRecord(payload)) {
    throw new AdBlueMediaError('invalid_response', 'The AdBlueMedia verification response was invalid.');
  }
  const status = payload.status;
  if (status !== 'pending' && status !== 'completed') {
    throw new AdBlueMediaError('invalid_response', 'The AdBlueMedia verification response had an unknown status.');
  }
  return {
    status,
    confirmedAt: typeof payload.confirmedAt === 'string' && !Number.isNaN(Date.parse(payload.confirmedAt)) ? payload.confirmedAt : null,
    offerId: typeof payload.offerId === 'string' ? payload.offerId : null,
  };
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}
