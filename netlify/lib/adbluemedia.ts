/**
 * AdBlueMedia server-side integration core.
 *
 * Official provider endpoints:
 *   Offers: https://dtvpp42hfuyb2.cloudfront.net/public/offers/feed.php
 *   Leads:  https://dtvpp42hfuyb2.cloudfront.net/public/external/check2.php
 *
 * Provider offer artwork (`network_icon`) is never hotlinked by the browser:
 * it is signed into a short-lived token and streamed through our same-origin
 * `/api/adbluemedia/icon` function, keeping the strict CSP image allow-list.
 *
 * The Offers API key and numeric publisher ID are read only from server
 * environment variables and are never returned to the browser or logged.
 *
 * Security model:
 *  - The visit session id (`s1`) is a random opaque value; no Roblox username
 *    or user ID is placed in provider tracking parameters.
 *  - `s2` identifies the selected reward/server only, not personal data.
 *  - Session and offer tokens are HMAC-signed server-side and expire.
 *  - Completion is reported only when a real check2.php lead matches the
 *    session, reward and selected offer using a response-field mapping that
 *    has been confirmed against a real authorized lead sample. Until that
 *    mapping is set below, verification fails closed.
 */

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

export const OFFERS_API_URL = 'https://dtvpp42hfuyb2.cloudfront.net/public/offers/feed.php';
export const VERIFICATION_API_URL = 'https://dtvpp42hfuyb2.cloudfront.net/public/external/check2.php';
export const ADBLUEMEDIA_PUBLISHER_ENV = 'ADBLUEMEDIA_PUBLISHER_ID';
export const ADBLUEMEDIA_API_KEY_ENV = 'ADBLUEMEDIA_API_KEY';
export const ICON_PROXY_PATH = '/api/adbluemedia/icon';

const ICON_TOKEN_PURPOSE = 'adbluemedia-icon-v1';
const ICON_MAX_BYTES = 512 * 1024;
const ICON_TIMEOUT_MS = 6000;
const ICON_MAX_REDIRECTS = 2;
const ICON_RATE_LIMIT = 240;
const ICON_CONTENT_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);
const UPSTREAM_TIMEOUT_MS = 8000;
const SESSION_TTL_SECONDS = 30 * 60;
const MAX_BODY_BYTES = 4096;
const MAX_OFFERS_RETURNED = 10;
const MAX_LEADS_TO_INSPECT = 500;
const RATE_LIMIT_WINDOW_MS = 60_000;
const OFFERS_RATE_LIMIT = 20;
const VERIFY_RATE_LIMIT = 60;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;
const SELECTION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{1,59}$/;

/**
 * Confirmed check2.php lead field mapping.
 *
 * `sessionField: 'sub1'` is evidenced by public AdBlueMedia/CPABuild
 * integrations that match `lead.sub1` to their visitor id. The reward and
 * offer fields must not be guessed: set `rewardField` and `offerFields` only
 * after inspecting an authorized, redacted check2.php lead response. While
 * either is null/empty, verification returns `verification_unavailable`
 * instead of risking a false completion.
 */
export interface LeadCorrelationProfile {
  sessionField: string;
  rewardField: string | null;
  offerFields: string[];
}

export const LEAD_CORRELATION_PROFILE: LeadCorrelationProfile = {
  sessionField: 'sub1',
  rewardField: null,
  offerFields: [],
};

export interface AdBlueMediaServerConfig {
  publisherId: string;
  apiKey: string;
}

export type AdBlueMediaServerErrorCode =
  | 'configuration_missing'
  | 'invalid_request'
  | 'invalid_session'
  | 'rate_limited'
  | 'provider_unavailable'
  | 'provider_auth_failed'
  | 'verification_unavailable'
  | 'method_not_allowed';

export class AdBlueMediaApiError extends Error {
  readonly code: AdBlueMediaServerErrorCode;
  readonly status: number;
  readonly missing: string[];
  readonly retryAfterSeconds: number | null;

  constructor(
    status: number,
    code: AdBlueMediaServerErrorCode,
    message: string,
    options: { missing?: string[]; retryAfterSeconds?: number | null } = {},
  ) {
    super(message);
    this.name = 'AdBlueMediaApiError';
    this.status = status;
    this.code = code;
    this.missing = options.missing ?? [];
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
  }
}

export interface SessionPayload {
  v: 1;
  typ: 'session';
  sid: string;
  s2: string;
  uid: number;
  username: string;
  iat: number;
  exp: number;
}

export interface OfferTokenPayload {
  v: 1;
  typ: 'offer';
  sid: string;
  s2: string;
  oid: string;
  /** Provider offer id when present in the feed; null otherwise. */
  pid: string | null;
  iat: number;
  exp: number;
}

export interface IconTokenPayload {
  v: 1;
  typ: 'icon';
  /** Exact provider `network_icon` URL, validated before signing. */
  url: string;
  iat: number;
  exp: number;
}

export interface NormalizedOffer {
  id: string;
  title: string;
  description: string;
  actionUrl: string;
  /** Same-origin signed proxy path for provider `network_icon`, or null. */
  iconUrl: string | null;
  verificationToken: string;
}

export interface OffersHandlerOptions {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export interface VerifyHandlerOptions extends OffersHandlerOptions {
  correlationProfile?: LeadCorrelationProfile;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function jsonResponse(
  body: unknown,
  options: { status?: number; headers?: Record<string, string> } = {},
): Response {
  return new Response(JSON.stringify(body), {
    status: options.status ?? 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(options.headers ?? {}),
    },
  });
}

function errorResponse(error: AdBlueMediaApiError): Response {
  const payload: {
    ok: false;
    error: { code: string; message: string; missing?: string[]; retryAfterSeconds?: number };
  } = {
    ok: false,
    error: { code: error.code, message: error.message },
  };
  const headers: Record<string, string> = {};
  if (error.missing.length > 0) payload.error.missing = error.missing;
  if (error.retryAfterSeconds !== null) {
    payload.error.retryAfterSeconds = error.retryAfterSeconds;
    headers['Retry-After'] = String(error.retryAfterSeconds);
  }
  if (error.code === 'method_not_allowed') headers.Allow = 'POST';
  return jsonResponse(payload, { status: error.status, headers });
}

function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(300, Math.ceil(seconds));
  const date = Date.parse(value);
  if (!Number.isNaN(date)) {
    const delta = Math.ceil((date - Date.now()) / 1000);
    return delta > 0 ? Math.min(300, delta) : null;
  }
  return null;
}

/** Reads and validates the server-side publisher configuration. */
export function readAdBlueMediaConfig(
  env: NodeJS.ProcessEnv = process.env,
): { ok: true; config: AdBlueMediaServerConfig } | { ok: false; missing: string[] } {
  const publisherId = (env[ADBLUEMEDIA_PUBLISHER_ENV] ?? '').trim();
  const apiKey = (env[ADBLUEMEDIA_API_KEY_ENV] ?? '').trim();
  const missing: string[] = [];
  if (!/^\d{3,20}$/.test(publisherId)) missing.push(ADBLUEMEDIA_PUBLISHER_ENV);
  if (apiKey.length < 16 || /\s/.test(apiKey) || apiKey.length > 256) missing.push(ADBLUEMEDIA_API_KEY_ENV);
  if (missing.length > 0) return { ok: false, missing };
  return { ok: true, config: { publisherId, apiKey } };
}

export function getClientIp(request: Request): string {
  const candidates = [
    request.headers.get('x-nf-client-connection-ip'),
    request.headers.get('x-forwarded-for')?.split(',')[0],
    request.headers.get('x-real-ip'),
  ];
  for (const raw of candidates) {
    const value = raw?.trim() ?? '';
    if (isIP(value) !== 0) return value;
  }
  return '';
}

export function getUserAgent(request: Request): string {
  const raw = request.headers.get('user-agent') ?? '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 512);
}

function signToken(payload: object, secret: string, purpose: string): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const mac = createHmac('sha256', secret).update(`${purpose}.${body}`).digest('base64url');
  return `${body}.${mac}`;
}

function verifyToken<T extends { exp: number }>(
  token: string,
  secret: string,
  purpose: string,
  nowMs: number,
): T | null {
  if (typeof token !== 'string' || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, mac] = parts;
  if (!body || !mac) return null;
  const expected = createHmac('sha256', secret).update(`${purpose}.${body}`).digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(mac, 'base64url');
  } catch {
    return null;
  }
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!isRecord(parsed) || typeof parsed.exp !== 'number') return null;
  if (parsed.exp * 1000 <= nowMs) return null;
  return parsed as T;
}

function checkRateLimit(key: string, limit: number, nowMs: number): void {
  if (rateBuckets.size > 2000) {
    for (const [bucketKey, bucket] of rateBuckets) {
      if (bucket.resetAt <= nowMs) rateBuckets.delete(bucketKey);
    }
  }
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= nowMs) {
    rateBuckets.set(key, { count: 1, resetAt: nowMs + RATE_LIMIT_WINDOW_MS });
    return;
  }
  if (existing.count >= limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000));
    throw new AdBlueMediaApiError(429, 'rate_limited', 'Too many locker requests. Please wait a moment and try again.', {
      retryAfterSeconds,
    });
  }
  existing.count += 1;
}

export function resetAdBlueMediaRateLimitsForTests(): void {
  rateBuckets.clear();
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  let text: string;
  try {
    text = await request.text();
  } catch {
    throw new AdBlueMediaApiError(400, 'invalid_request', 'Request body could not be read.');
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) {
    throw new AdBlueMediaApiError(413 as number, 'invalid_request', 'Request body is too large.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AdBlueMediaApiError(400, 'invalid_request', 'Request body must be valid JSON.');
  }
  if (!isRecord(parsed)) throw new AdBlueMediaApiError(400, 'invalid_request', 'Request body must be a JSON object.');
  return parsed;
}

/** Accepts only an https provider artwork URL on a public hostname. */
export function safeProviderImageUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (!host || !host.includes('.') || host === 'localhost' || host.endsWith('.localhost')) return null;
  if (host.endsWith('.local') || host.endsWith('.internal') || isIP(host) !== 0) return null;
  return url.toString();
}

function safeOfferUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    return value;
  } catch {
    return null;
  }
}

/** Decodes common HTML entities in provider display text without rendering HTML. */
export function decodeProviderText(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, digits: string) => {
      const code = Number.parseInt(digits, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function buildProviderUrl(base: string, config: AdBlueMediaServerConfig, params: Record<string, string>): string {
  const url = new URL(base);
  url.searchParams.set('user_id', config.publisherId);
  url.searchParams.set('api_key', config.apiKey);
  for (const [key, value] of Object.entries(params)) {
    if (value !== '') url.searchParams.set(key, value);
  }
  return url.toString();
}

async function fetchUpstream(
  url: string,
  fetchImpl: typeof fetch,
): Promise<{ status: number; text: string; headers: Headers }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json, text/javascript, */*; q=0.01' },
      cache: 'no-store',
      signal: controller.signal,
    });
    const text = await response.text();
    return { status: response.status, text, headers: response.headers };
  } catch {
    throw new AdBlueMediaApiError(
      504,
      'provider_unavailable',
      'AdBlueMedia did not respond. Please try again shortly.',
    );
  } finally {
    clearTimeout(timer);
  }
}

function assertUpstreamOk(result: { status: number; text: string; headers: Headers }): void {
  if (result.status === 429) {
    throw new AdBlueMediaApiError(
      429,
      'rate_limited',
      'AdBlueMedia is rate-limiting requests. Please wait a moment and try again.',
      { retryAfterSeconds: parseRetryAfter(result.headers.get('retry-after')) ?? 10 },
    );
  }
  if (result.status < 200 || result.status >= 300) {
    throw new AdBlueMediaApiError(502, 'provider_unavailable', 'AdBlueMedia returned an unexpected response.');
  }
}

function normalizeFeedOffers(
  payload: unknown,
  session: { sid: string; s2: string; iat: number; exp: number },
  config: AdBlueMediaServerConfig,
): NormalizedOffer[] {
  if (!Array.isArray(payload)) {
    throw new AdBlueMediaApiError(502, 'provider_unavailable', 'AdBlueMedia returned an unexpected offers response.');
  }
  const offers: NormalizedOffer[] = [];
  for (const raw of payload.slice(0, MAX_OFFERS_RETURNED)) {
    if (!isRecord(raw)) continue;
    if (typeof raw.anchor !== 'string' || raw.anchor.trim() === '' || raw.anchor.length > 240) continue;
    const actionUrl = safeOfferUrl(raw.url);
    if (!actionUrl) continue;
    const id = `of_${randomBytes(9).toString('base64url')}`;
    const providerId =
      typeof raw.id === 'string' || typeof raw.id === 'number' ? String(raw.id).slice(0, 120) : null;
    const offerPayload: OfferTokenPayload = {
      v: 1,
      typ: 'offer',
      sid: session.sid,
      s2: session.s2,
      oid: id,
      pid: providerId && providerId.length > 0 ? providerId : null,
      iat: session.iat,
      exp: session.exp,
    };
    const providerIconUrl = safeProviderImageUrl(raw.network_icon);
    let iconUrl: string | null = null;
    if (providerIconUrl) {
      const iconPayload: IconTokenPayload = {
        v: 1,
        typ: 'icon',
        url: providerIconUrl,
        iat: session.iat,
        exp: session.exp,
      };
      iconUrl = `${ICON_PROXY_PATH}?t=${encodeURIComponent(
        signToken(iconPayload, config.apiKey, ICON_TOKEN_PURPOSE),
      )}`;
    }
    offers.push({
      id,
      title: decodeProviderText(raw.anchor),
      description: typeof raw.conversion === 'string' ? decodeProviderText(raw.conversion) : '',
      actionUrl,
      iconUrl,
      verificationToken: signToken(offerPayload, config.apiKey, 'adbluemedia-offer-v1'),
    });
  }
  return offers;
}

/**
 * POST /api/adbluemedia/offers
 * Body: { username, robloxUserId, selection: { kind, id } }
 */
export async function handleAdBlueMediaOffersRequest(
  request: Request,
  options: OffersHandlerOptions = {},
): Promise<Response> {
  if (request.method !== 'POST') {
    return errorResponse(new AdBlueMediaApiError(405, 'method_not_allowed', 'Use POST for AdBlueMedia offers.'));
  }

  const configResult = readAdBlueMediaConfig(options.env ?? process.env);
  if (!configResult.ok) {
    return errorResponse(
      new AdBlueMediaApiError(
        503,
        'configuration_missing',
        'AdBlueMedia publisher configuration is missing on the server.',
        { missing: configResult.missing },
      ),
    );
  }
  const config = configResult.config;
  const now = options.now?.() ?? Date.now();

  try {
    const body = await readJsonBody(request);
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const robloxUserId = body.robloxUserId;
    const selection = body.selection;
    if (!USERNAME_PATTERN.test(username)) {
      throw new AdBlueMediaApiError(400, 'invalid_request', 'A valid Roblox username is required.');
    }
    if (
      typeof robloxUserId !== 'number' ||
      !Number.isSafeInteger(robloxUserId) ||
      robloxUserId <= 0
    ) {
      throw new AdBlueMediaApiError(400, 'invalid_request', 'A valid Roblox user ID is required.');
    }
    if (
      !isRecord(selection) ||
      (selection.kind !== 'reward' && selection.kind !== 'server') ||
      typeof selection.id !== 'string' ||
      !SELECTION_ID_PATTERN.test(selection.id)
    ) {
      throw new AdBlueMediaApiError(400, 'invalid_request', 'A valid selected reward or server is required.');
    }

    const ip = getClientIp(request);
    checkRateLimit(`offers:${ip || 'unknown'}`, OFFERS_RATE_LIMIT, now);

    const sessionId = randomBytes(18).toString('base64url');
    const rewardToken = `${selection.kind === 'reward' ? 'r' : 's'}_${selection.id.toLowerCase()}`;
    const iat = Math.floor(now / 1000);
    const exp = iat + SESSION_TTL_SECONDS;
    const sessionPayload: SessionPayload = {
      v: 1,
      typ: 'session',
      sid: sessionId,
      s2: rewardToken,
      uid: robloxUserId,
      username,
      iat,
      exp,
    };
    const sessionToken = signToken(sessionPayload, config.apiKey, 'adbluemedia-session-v1');

    const providerUrl = buildProviderUrl(OFFERS_API_URL, config, {
      s1: sessionId,
      s2: rewardToken,
      ip,
      user_agent: getUserAgent(request),
    });
    const upstream = await fetchUpstream(providerUrl, options.fetchImpl ?? fetch);
    assertUpstreamOk(upstream);

    let payload: unknown;
    try {
      payload = JSON.parse(upstream.text);
    } catch {
      const plain = upstream.text.trim().toLowerCase();
      if (plain === 'auth error' || plain === 'auth error.') {
        throw new AdBlueMediaApiError(
          502,
          'provider_auth_failed',
          'AdBlueMedia rejected the publisher credentials. Check the server-side publisher configuration.',
        );
      }
      throw new AdBlueMediaApiError(502, 'provider_unavailable', 'AdBlueMedia returned an unreadable offers response.');
    }

    const offers = normalizeFeedOffers(payload, { sid: sessionId, s2: rewardToken, iat, exp }, config);
    return jsonResponse({
      ok: true,
      sessionToken,
      expiresAt: new Date(exp * 1000).toISOString(),
      offers,
      fetchedAt: new Date(now).toISOString(),
    });
  } catch (error) {
    if (error instanceof AdBlueMediaApiError) return errorResponse(error);
    return errorResponse(
      new AdBlueMediaApiError(502, 'provider_unavailable', 'AdBlueMedia offers could not be loaded.'),
    );
  }
}

interface FetchedIcon {
  contentType: string;
  body: ArrayBuffer;
}

async function fetchIconUpstream(url: string, fetchImpl: typeof fetch): Promise<FetchedIcon | null> {
  let target = url;
  for (let redirect = 0; redirect <= ICON_MAX_REDIRECTS; redirect += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ICON_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetchImpl(target, {
        method: 'GET',
        headers: {
          Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,image/x-icon,image/*;q=0.8',
          'User-Agent': 'Mozilla/5.0 (compatible; StealAnEggLocker/1.0)',
        },
        redirect: 'manual',
        cache: 'no-store',
        signal: controller.signal,
      });
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location || redirect === ICON_MAX_REDIRECTS) return null;
      let resolved: string;
      try {
        resolved = new URL(location, target).toString();
      } catch {
        return null;
      }
      const safeRedirect = safeProviderImageUrl(resolved);
      if (!safeRedirect) return null;
      target = safeRedirect;
      continue;
    }
    if (!response.ok) return null;
    const contentType = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (!ICON_CONTENT_TYPES.has(contentType)) return null;
    const declaredLength = Number(response.headers.get('content-length') ?? '');
    if (Number.isFinite(declaredLength) && declaredLength > ICON_MAX_BYTES) return null;
    let body: ArrayBuffer;
    try {
      body = await response.arrayBuffer();
    } catch {
      return null;
    }
    if (body.byteLength === 0 || body.byteLength > ICON_MAX_BYTES) return null;
    return { contentType, body };
  }
  return null;
}

/**
 * GET /api/adbluemedia/icon?t=<signed-token>
 * Streams the exact provider `network_icon` through our own origin so the CSP
 * stays `img-src 'self' data: https://*.rbxcdn.com`. Invalid/expired tokens,
 * unsafe URLs, non-image responses and upstream failures all return 404 so
 * the offer row falls back to its clean built-in icon.
 */
export async function handleAdBlueMediaIconRequest(
  request: Request,
  options: OffersHandlerOptions = {},
): Promise<Response> {
  const noStoreHeaders = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { ...noStoreHeaders, Allow: 'GET, HEAD' } });
  }
  const configResult = readAdBlueMediaConfig(options.env ?? process.env);
  if (!configResult.ok) return new Response(null, { status: 503, headers: noStoreHeaders });
  const now = options.now?.() ?? Date.now();
  const token = new URL(request.url).searchParams.get('t') ?? '';
  const payload = verifyToken<IconTokenPayload>(token, configResult.config.apiKey, ICON_TOKEN_PURPOSE, now);
  if (!payload || payload.typ !== 'icon') return new Response(null, { status: 404, headers: noStoreHeaders });
  const target = safeProviderImageUrl(payload.url);
  if (!target) return new Response(null, { status: 404, headers: noStoreHeaders });

  try {
    const ip = getClientIp(request);
    checkRateLimit(`icon:${ip || 'unknown'}`, ICON_RATE_LIMIT, now);
    const image = await fetchIconUpstream(target, options.fetchImpl ?? fetch);
    if (!image) return new Response(null, { status: 404, headers: noStoreHeaders });
    return new Response(request.method === 'HEAD' ? null : image.body, {
      status: 200,
      headers: {
        'Content-Type': image.contentType,
        'Content-Length': String(image.body.byteLength),
        'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin',
      },
    });
  } catch (error) {
    if (error instanceof AdBlueMediaApiError && error.code === 'rate_limited') {
      return new Response(null, {
        status: 429,
        headers: {
          ...noStoreHeaders,
          ...(error.retryAfterSeconds ? { 'Retry-After': String(error.retryAfterSeconds) } : {}),
        },
      });
    }
    return new Response(null, { status: 404, headers: noStoreHeaders });
  }
}

/** Parses check2.php JSON/JSONP responses without exposing raw lead data. */
export function parseVerificationLeads(text: string): Record<string, unknown>[] {
  const trimmed = text.trim();
  if (trimmed === '' || /^\/\/.*$/m.test(trimmed) && !trimmed.includes('[')) return [];
  const start = trimmed.indexOf('[');
  const end = trimmed.lastIndexOf(']');
  if (start === -1 || end < start) {
    throw new AdBlueMediaApiError(502, 'provider_unavailable', 'AdBlueMedia returned an unreadable verification response.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    throw new AdBlueMediaApiError(502, 'provider_unavailable', 'AdBlueMedia returned an unreadable verification response.');
  }
  if (!Array.isArray(parsed)) {
    throw new AdBlueMediaApiError(502, 'provider_unavailable', 'AdBlueMedia returned an unexpected verification response.');
  }
  return parsed.filter(isRecord).slice(0, MAX_LEADS_TO_INSPECT);
}

export function leadCorrelationIsConfirmed(profile: LeadCorrelationProfile): boolean {
  return Boolean(profile.sessionField && profile.rewardField && profile.offerFields.length > 0);
}

function leadField(lead: Record<string, unknown>, field: string): string | null {
  const value = lead[field];
  if (typeof value === 'string' && value.length > 0) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

/**
 * Matches a real check2.php lead against the signed session and selected
 * offer. Returns true only when every confirmed correlation field matches.
 */
export function leadMatchesSession(
  leads: Record<string, unknown>[],
  session: SessionPayload,
  offer: OfferTokenPayload,
  profile: LeadCorrelationProfile = LEAD_CORRELATION_PROFILE,
): boolean {
  if (!leadCorrelationIsConfirmed(profile)) return false;
  if (!offer.pid) return false;
  for (const lead of leads) {
    if (leadField(lead, profile.sessionField) !== session.sid) continue;
    if (leadField(lead, profile.rewardField as string) !== session.s2) continue;
    const offerMatches = profile.offerFields.some((field) => {
      const leadValue = leadField(lead, field);
      return leadValue !== null && leadValue === offer.pid;
    });
    if (offerMatches) return true;
  }
  return false;
}

/**
 * POST /api/adbluemedia/verify
 * Body: { sessionToken, offerToken }
 */
export async function handleAdBlueMediaVerifyRequest(
  request: Request,
  options: VerifyHandlerOptions = {},
): Promise<Response> {
  if (request.method !== 'POST') {
    return errorResponse(new AdBlueMediaApiError(405, 'method_not_allowed', 'Use POST for AdBlueMedia verification.'));
  }

  const configResult = readAdBlueMediaConfig(options.env ?? process.env);
  if (!configResult.ok) {
    return errorResponse(
      new AdBlueMediaApiError(
        503,
        'configuration_missing',
        'AdBlueMedia publisher configuration is missing on the server.',
        { missing: configResult.missing },
      ),
    );
  }
  const config = configResult.config;
  const now = options.now?.() ?? Date.now();

  try {
    const body = await readJsonBody(request);
    const sessionToken = body.sessionToken;
    const offerToken = body.offerToken;
    if (typeof sessionToken !== 'string' || typeof offerToken !== 'string') {
      throw new AdBlueMediaApiError(400, 'invalid_request', 'Session and offer tokens are required.');
    }

    const session = verifyToken<SessionPayload>(sessionToken, config.apiKey, 'adbluemedia-session-v1', now);
    const offer = verifyToken<OfferTokenPayload>(offerToken, config.apiKey, 'adbluemedia-offer-v1', now);
    if (
      !session ||
      !offer ||
      session.typ !== 'session' ||
      offer.typ !== 'offer' ||
      session.sid !== offer.sid ||
      session.s2 !== offer.s2
    ) {
      throw new AdBlueMediaApiError(
        400,
        'invalid_session',
        'This AdBlueMedia verification session is invalid or expired. Reopen the locker to try again.',
      );
    }

    const ip = getClientIp(request);
    checkRateLimit(`verify:${ip || 'unknown'}`, VERIFY_RATE_LIMIT, now);

    const profile = options.correlationProfile ?? LEAD_CORRELATION_PROFILE;
    if (!leadCorrelationIsConfirmed(profile)) {
      throw new AdBlueMediaApiError(
        503,
        'verification_unavailable',
        'AdBlueMedia lead correlation has not been confirmed against an authorized lead response yet.',
      );
    }

    const verificationUrl = buildProviderUrl(VERIFICATION_API_URL, config, { testing: '0' });
    // Keep the documented `callback` query parameter present but empty so the
    // provider returns the JSON/JSONP lead array rather than a comment-only body.
    const verificationRequestUrl = new URL(verificationUrl);
    verificationRequestUrl.searchParams.set('callback', '');
    const upstream = await fetchUpstream(verificationRequestUrl.toString(), options.fetchImpl ?? fetch);
    assertUpstreamOk(upstream);
    const leads = parseVerificationLeads(upstream.text);
    if (leadMatchesSession(leads, session, offer, profile)) {
      return jsonResponse({
        ok: true,
        status: 'completed',
        offerId: offer.oid,
        confirmedAt: new Date(now).toISOString(),
      });
    }
    return jsonResponse({ ok: true, status: 'pending', offerId: offer.oid, confirmedAt: null });
  } catch (error) {
    if (error instanceof AdBlueMediaApiError) return errorResponse(error);
    return errorResponse(
      new AdBlueMediaApiError(502, 'provider_unavailable', 'AdBlueMedia verification could not be checked.'),
    );
  }
}
