/**
 * Netlify Function — public Roblox profile lookup
 * ------------------------------------------------
 * GET /api/roblox/profile?username=<Roblox username>
 *
 * Uses only the official public Roblox endpoints:
 *   POST https://users.roblox.com/v1/usernames/users
 *   GET  https://users.roblox.com/v1/users/{userId}
 *   GET  https://thumbnails.roblox.com/v1/users/avatar-headshot
 *        ?userIds={userId}&size=150x150&format=Png&isCircular=false
 *
 * The Roblox APIs do not send CORS headers, so the browser calls this
 * same-origin function instead of Roblox directly. No cookies, tokens,
 * passwords, private account data or credentials are requested or forwarded.
 * Successful profiles are cached in memory for five minutes and duplicate
 * in-flight lookups are coalesced to respect Roblox rate limits.
 */

export const config = {
  path: '/api/roblox/profile',
};

const USERS_API = 'https://users.roblox.com';
const THUMBNAILS_API = 'https://thumbnails.roblox.com';
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;
const UPSTREAM_TIMEOUT_MS = 7000;
const THUMBNAIL_TIMEOUT_MS = 4500;
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const THUMBNAIL_RETRY_DELAY_MS = 350;

export interface RobloxProfile {
  id: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  hasVerifiedBadge: boolean;
  isBanned: boolean;
}

interface CacheEntry {
  expiresAt: number;
  profile: RobloxProfile;
}

const profileCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<RobloxProfile>>();

class ApiFailure extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSeconds: number | null;

  constructor(status: number, code: string, message: string, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = 'ApiFailure';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function jsonResponse(
  body: unknown,
  options: { status?: number; cache?: boolean; headers?: Record<string, string> } = {},
): Response {
  const status = options.status ?? 200;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...(options.headers ?? {}),
  };
  if (options.cache) {
    headers['Cache-Control'] = 'public, max-age=60, stale-while-revalidate=240';
    headers['Netlify-CDN-Cache-Control'] = 'public, s-maxage=300, stale-while-revalidate=600';
  } else {
    headers['Cache-Control'] = 'no-store';
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function errorResponse(failure: ApiFailure): Response {
  const error: { code: string; message: string; retryAfterSeconds?: number } = {
    code: failure.code,
    message: failure.message,
  };
  const headers: Record<string, string> = {};
  if (failure.retryAfterSeconds !== null) {
    error.retryAfterSeconds = failure.retryAfterSeconds;
    headers['Retry-After'] = String(failure.retryAfterSeconds);
  }
  return jsonResponse({ ok: false, error }, { status: failure.status, cache: false, headers });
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestJson(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<{ status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(init.headers ?? {}),
      },
    });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ApiFailure(504, 'upstream_timeout', 'Roblox did not respond in time. Please try again.');
    }
    throw new ApiFailure(503, 'upstream_unavailable', 'Roblox could not be reached. Please try again.', null);
  } finally {
    clearTimeout(timer);
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (response.status === 429) {
    const retryAfter = parseRetryAfter(response.headers.get('retry-after'));
    throw new ApiFailure(
      429,
      'rate_limited',
      'Roblox is rate limiting profile lookups. Please wait a moment and try again.',
      retryAfter ?? 5,
    );
  }

  return { status: response.status, data };
}

function ensureSuccess(result: { status: number; data: unknown }, notFoundMeansMissingUser = false): unknown {
  if (result.status >= 200 && result.status < 300) return result.data;
  if (notFoundMeansMissingUser && result.status === 404) {
    throw new ApiFailure(404, 'not_found', 'No Roblox account was found with that username.');
  }
  if (result.status === 503 || result.status === 504) {
    throw new ApiFailure(result.status, 'upstream_unavailable', 'Roblox is temporarily unavailable. Please try again.');
  }
  throw new ApiFailure(502, 'upstream_unavailable', 'Roblox returned an unexpected response. Please try again.');
}

/** Accepts only https image URLs on Roblox's official thumbnail CDN. */
function safeAvatarUrl(value: unknown): string | null {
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

async function findUserId(username: string): Promise<number> {
  const result = await requestJson(
    `${USERS_API}/v1/usernames/users`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
    },
    UPSTREAM_TIMEOUT_MS,
  );
  if (result.status === 400) {
    throw new ApiFailure(400, 'invalid_username', 'That Roblox username is not valid.');
  }
  const data = ensureSuccess(result);
  if (!isRecord(data) || !Array.isArray(data.data)) {
    throw new ApiFailure(502, 'upstream_unavailable', 'Roblox returned an unexpected username response.');
  }
  const match = data.data.find((entry) => isRecord(entry) && typeof entry.id === 'number' && entry.id > 0);
  if (!match || !isRecord(match)) {
    throw new ApiFailure(404, 'not_found', 'No Roblox account was found with that username.');
  }
  if (typeof match.id !== 'number' || !Number.isSafeInteger(match.id) || match.id <= 0) {
    throw new ApiFailure(502, 'upstream_unavailable', 'Roblox returned an invalid user ID.');
  }
  return match.id;
}

async function fetchProfile(userId: number): Promise<Record<string, unknown>> {
  const result = await requestJson(`${USERS_API}/v1/users/${userId}`, { method: 'GET' }, UPSTREAM_TIMEOUT_MS);
  const data = ensureSuccess(result, true);
  if (!isRecord(data)) {
    throw new ApiFailure(502, 'upstream_unavailable', 'Roblox returned an unexpected profile response.');
  }
  if (
    typeof data.id !== 'number' ||
    !Number.isSafeInteger(data.id) ||
    data.id <= 0 ||
    data.id !== userId ||
    typeof data.name !== 'string' ||
    data.name.trim() === '' ||
    typeof data.displayName !== 'string' ||
    data.displayName.trim() === ''
  ) {
    throw new ApiFailure(502, 'upstream_unavailable', 'Roblox returned incomplete profile information.');
  }
  return data;
}

async function fetchAvatarUrl(userId: number): Promise<string | null> {
  const url = `${THUMBNAILS_API}/v1/users/avatar-headshot?userIds=${userId}&size=150x150&format=Png&isCircular=false`;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let result: { status: number; data: unknown };
    try {
      result = await requestJson(url, { method: 'GET' }, THUMBNAIL_TIMEOUT_MS);
    } catch {
      return null;
    }
    if (result.status < 200 || result.status >= 300) return null;
    if (!isRecord(result.data) || !Array.isArray(result.data.data)) return null;
    const item = result.data.data.find((entry) => isRecord(entry) && entry.targetId === userId);
    if (!isRecord(item)) return null;
    const avatarUrl = safeAvatarUrl(item.imageUrl);
    if (item.state === 'Completed' && avatarUrl) return avatarUrl;
    if (item.state === 'Pending' && attempt === 0) {
      await sleep(THUMBNAIL_RETRY_DELAY_MS);
      continue;
    }
    return null;
  }
  return null;
}

async function resolveProfile(username: string): Promise<RobloxProfile> {
  const userId = await findUserId(username);
  const data = await fetchProfile(userId);
  const avatarUrl = await fetchAvatarUrl(userId);
  return {
    id: userId,
    username: data.name as string,
    displayName: data.displayName as string,
    avatarUrl,
    hasVerifiedBadge: data.hasVerifiedBadge === true,
    isBanned: data.isBanned === true,
  };
}

function getCachedProfile(key: string): RobloxProfile | null {
  const entry = profileCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    profileCache.delete(key);
    return null;
  }
  return entry.profile;
}

function cacheProfile(key: string, profile: RobloxProfile): void {
  if (profileCache.size >= CACHE_MAX_ENTRIES) {
    const oldest = profileCache.keys().next().value;
    if (oldest !== undefined) profileCache.delete(oldest);
  }
  profileCache.set(key, { profile, expiresAt: Date.now() + CACHE_TTL_MS });
}

async function getProfile(username: string): Promise<RobloxProfile> {
  const key = username.toLowerCase();
  const cached = getCachedProfile(key);
  if (cached) return cached;

  const pending = inFlight.get(key);
  if (pending) return pending;

  const request = resolveProfile(username).then((profile) => {
    cacheProfile(key, profile);
    return profile;
  });
  inFlight.set(key, request);
  const clear = () => {
    if (inFlight.get(key) === request) inFlight.delete(key);
  };
  void request.then(clear, clear);
  return request;
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'GET') {
    return jsonResponse(
      { ok: false, error: { code: 'method_not_allowed', message: 'Use GET for Roblox profile lookups.' } },
      { status: 405, headers: { Allow: 'GET' } },
    );
  }

  let username: string | null = null;
  try {
    username = new URL(request.url).searchParams.get('username');
  } catch {
    username = null;
  }
  const trimmed = username?.trim() ?? '';
  if (!USERNAME_PATTERN.test(trimmed)) {
    return errorResponse(
      new ApiFailure(400, 'invalid_username', 'Enter a valid Roblox username (3–20 letters, numbers or underscores).'),
    );
  }

  try {
    const profile = await getProfile(trimmed);
    return jsonResponse({ ok: true, profile, fetchedAt: new Date().toISOString() }, { cache: true });
  } catch (error) {
    if (error instanceof ApiFailure) return errorResponse(error);
    return errorResponse(new ApiFailure(502, 'upstream_unavailable', 'Roblox profile lookup failed. Please try again.'));
  }
}

/** Test helper: clears the in-memory profile cache. */
export function resetRobloxProfileCacheForTests(): void {
  profileCache.clear();
  inFlight.clear();
}
