/**
 * Public Roblox profile lookup (client side).
 *
 * The browser calls our own same-origin Netlify Function at
 * `/api/roblox/profile`, which in turn calls the official Roblox endpoints:
 *   POST https://users.roblox.com/v1/usernames/users
 *   GET  https://users.roblox.com/v1/users/{userId}
 *   GET  https://thumbnails.roblox.com/v1/users/avatar-headshot...
 *
 * Roblox's public APIs do not send CORS headers, so calling them directly from
 * the browser is not possible. The function also provides server-side caching
 * so we do not hit Roblox on every popup open.
 *
 * Nothing here requests authentication, cookies, passwords or private data.
 */

export interface RobloxProfile {
  id: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  hasVerifiedBadge: boolean;
  isBanned: boolean;
}

export type RobloxLookupErrorCode =
  | 'invalid_username'
  | 'not_found'
  | 'rate_limited'
  | 'unavailable'
  | 'invalid_response';

export class RobloxLookupError extends Error {
  readonly code: RobloxLookupErrorCode;
  readonly retryAfterSeconds: number | null;

  constructor(
    code: RobloxLookupErrorCode,
    message: string,
    options: { retryAfterSeconds?: number | null; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = 'RobloxLookupError';
    this.code = code;
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
  }
}

export const ROBLOX_USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;
const PROFILE_ENDPOINT = '/api/roblox/profile';
const LOOKUP_CACHE_TTL_MS = 5 * 60 * 1000;
const LOOKUP_CACHE_MAX_ENTRIES = 100;
const REQUEST_TIMEOUT_MS = 12000;

interface CacheEntry {
  expiresAt: number;
  profile: RobloxProfile;
}

const profileCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<RobloxProfile>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Only accepts https image URLs hosted by Roblox's official thumbnail CDN
 * (`*.rbxcdn.com`), matching the CSP img-src allowlist.
 */
export function safeRobloxAvatarUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    if (url.username || url.password || url.port) return null;
    const host = url.hostname.toLowerCase();
    if (host !== 'rbxcdn.com' && !host.endsWith('.rbxcdn.com')) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function parseErrorMessage(payload: unknown): { code: string | null; retryAfterSeconds: number | null } {
  if (!isRecord(payload) || !isRecord(payload.error)) return { code: null, retryAfterSeconds: null };
  const code = typeof payload.error.code === 'string' ? payload.error.code : null;
  const seconds = payload.error.retryAfterSeconds;
  const retryAfterSeconds = typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
  return { code, retryAfterSeconds };
}

function parseRetryAfterHeader(response: Response): number | null {
  const raw = response.headers.get('retry-after');
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(300, Math.ceil(seconds));
  const date = Date.parse(raw);
  if (!Number.isNaN(date)) {
    const delta = Math.ceil((date - Date.now()) / 1000);
    return delta > 0 ? Math.min(300, delta) : null;
  }
  return null;
}

function parseProfilePayload(payload: unknown, requestedUsername: string): RobloxProfile {
  if (!isRecord(payload) || payload.ok !== true || !isRecord(payload.profile)) {
    throw new RobloxLookupError('invalid_response', 'Roblox profile response was not valid.');
  }
  const raw = payload.profile;
  const id = raw.id;
  const username = raw.username;
  const displayName = raw.displayName;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) {
    throw new RobloxLookupError('invalid_response', 'Roblox profile response had an invalid user ID.');
  }
  if (typeof username !== 'string' || username.trim() === '' || username.length > 20) {
    throw new RobloxLookupError('invalid_response', 'Roblox profile response had an invalid username.');
  }
  if (typeof displayName !== 'string' || displayName.trim() === '' || displayName.length > 64) {
    throw new RobloxLookupError('invalid_response', 'Roblox profile response had an invalid display name.');
  }
  if (username.toLowerCase() !== requestedUsername.toLowerCase()) {
    throw new RobloxLookupError('invalid_response', 'Roblox profile response did not match the requested username.');
  }
  return {
    id,
    username,
    displayName,
    avatarUrl: safeRobloxAvatarUrl(raw.avatarUrl),
    hasVerifiedBadge: raw.hasVerifiedBadge === true,
    isBanned: raw.isBanned === true,
  };
}

async function performLookup(requestedUsername: string, fetchImpl: typeof fetch): Promise<RobloxProfile> {
  const url = `${PROFILE_ENDPOINT}?username=${encodeURIComponent(requestedUsername)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'omit',
      signal: controller.signal,
    });
  } catch (error) {
    throw new RobloxLookupError('unavailable', 'Roblox profile lookup is temporarily unavailable.', { cause: error });
  } finally {
    clearTimeout(timer);
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const { code, retryAfterSeconds } = parseErrorMessage(payload);
    if (response.status === 404 || code === 'not_found') {
      throw new RobloxLookupError('not_found', 'Roblox account not found.');
    }
    if (response.status === 400 || code === 'invalid_username') {
      throw new RobloxLookupError('invalid_username', 'Roblox username is not valid.');
    }
    if (response.status === 429 || code === 'rate_limited') {
      throw new RobloxLookupError('rate_limited', 'Roblox is rate limiting profile lookups.', {
        retryAfterSeconds: retryAfterSeconds ?? parseRetryAfterHeader(response),
      });
    }
    throw new RobloxLookupError('unavailable', 'Roblox profile lookup is temporarily unavailable.');
  }

  return parseProfilePayload(payload, requestedUsername);
}

/**
 * Returns the real public Roblox profile for a username. Successful lookups
 * are cached for five minutes and simultaneous lookups of the same username
 * share one request. Errors are never cached.
 */
export function lookupRobloxProfile(input: string, fetchImpl: typeof fetch = fetch): Promise<RobloxProfile> {
  const username = input.trim();
  if (!ROBLOX_USERNAME_PATTERN.test(username)) {
    return Promise.reject(new RobloxLookupError('invalid_username', 'Roblox username is not valid.'));
  }
  const key = username.toLowerCase();

  const cached = profileCache.get(key);
  if (cached) {
    if (cached.expiresAt > Date.now()) return Promise.resolve(cached.profile);
    profileCache.delete(key);
  }

  const pending = inFlight.get(key);
  if (pending) return pending;

  const request = performLookup(username, fetchImpl).then((profile) => {
    if (profileCache.size >= LOOKUP_CACHE_MAX_ENTRIES) {
      const oldestKey = profileCache.keys().next().value;
      if (oldestKey !== undefined) profileCache.delete(oldestKey);
    }
    profileCache.set(key, { profile, expiresAt: Date.now() + LOOKUP_CACHE_TTL_MS });
    return profile;
  });

  inFlight.set(key, request);
  const clearInFlight = () => {
    if (inFlight.get(key) === request) inFlight.delete(key);
  };
  void request.then(clearInFlight, clearInFlight);
  return request;
}

/** Test helper: clears the in-memory lookup cache. */
export function clearRobloxProfileCache(): void {
  profileCache.clear();
  inFlight.clear();
}
