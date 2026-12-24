import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AdBlueMediaApiError,
  decodeProviderText,
  handleAdBlueMediaOffersRequest,
  handleAdBlueMediaVerifyRequest,
  leadMatchesSession,
  parseVerificationLeads,
  readAdBlueMediaConfig,
  resetAdBlueMediaRateLimitsForTests,
  type LeadCorrelationProfile,
  type OfferTokenPayload,
  type SessionPayload,
} from '../../netlify/lib/adbluemedia';
import robloxHandler, {
  resetRobloxProfileCacheForTests,
} from '../../netlify/functions/roblox-profile.mts';

const TEST_API_KEY = 'test-only-dummy-key-0123456789abcdef';
const TEST_ENV = {
  ADBLUEMEDIA_PUBLISHER_ID: '123456',
  ADBLUEMEDIA_API_KEY: TEST_API_KEY,
};
const NOW = Date.UTC(2026, 11, 24, 18, 0, 0);
const SAFE_IP = '203.0.113.10';

function request(
  path: string,
  options: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Request {
  const headers: Record<string, string> = {
    'x-nf-client-connection-ip': SAFE_IP,
    'user-agent': 'StealAnEggTest/1.0',
    ...(options.headers ?? {}),
  };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  return new Request(`https://steal-an-egg-o9qg.netlify.app${path}`, {
    method: options.method ?? 'POST',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

function feedOffer(index: number | string, overrides: Record<string, unknown> = {}) {
  return {
    id: `provider-offer-${index}`,
    name: 'Provider Offer',
    anchor: `Install Offer ${index} and&nbsp;play`,
    conversion: `Complete level ${index}`,
    url: `https://offers.example.test/click/${index}?s1=test`,
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

const OFFERS_BODY = {
  username: 'Roblox',
  robloxUserId: 1,
  selection: { kind: 'reward', id: 'aurora-gragon' },
};

const CONFIRMED_TEST_PROFILE: LeadCorrelationProfile = {
  sessionField: 'sub1',
  rewardField: 'sub2',
  offerFields: ['offer_id'],
};

async function issueTokens(fetchImpl: typeof fetch, now = NOW) {
  const response = await handleAdBlueMediaOffersRequest(request('/api/adbluemedia/offers', { body: OFFERS_BODY }), {
    env: TEST_ENV,
    now: () => now,
    fetchImpl,
  });
  expect(response.status).toBe(200);
  return (await response.json()) as {
    ok: true;
    sessionToken: string;
    expiresAt: string;
    offers: { id: string; verificationToken: string }[];
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetAdBlueMediaRateLimitsForTests();
  resetRobloxProfileCacheForTests();
});

describe('AdBlueMedia server configuration', () => {
  it('reads only a valid numeric publisher id and API key from the server environment', () => {
    expect(readAdBlueMediaConfig(TEST_ENV)).toEqual({
      ok: true,
      config: { publisherId: '123456', apiKey: TEST_API_KEY },
    });
    expect(readAdBlueMediaConfig({})).toEqual({
      ok: false,
      missing: ['ADBLUEMEDIA_PUBLISHER_ID', 'ADBLUEMEDIA_API_KEY'],
    });
    expect(readAdBlueMediaConfig({ ADBLUEMEDIA_PUBLISHER_ID: 'abc', ADBLUEMEDIA_API_KEY: 'short' })).toEqual({
      ok: false,
      missing: ['ADBLUEMEDIA_PUBLISHER_ID', 'ADBLUEMEDIA_API_KEY'],
    });
  });

  it('never calls the provider and fails closed when configuration is missing', async () => {
    const fetchSpy = vi.fn();
    const response = await handleAdBlueMediaOffersRequest(request('/api/adbluemedia/offers', { body: OFFERS_BODY }), {
      env: {},
      fetchImpl: fetchSpy as unknown as typeof fetch,
    });
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const payload = await response.json();
    expect(payload).toEqual({
      ok: false,
      error: {
        code: 'configuration_missing',
        message: 'AdBlueMedia publisher configuration is missing on the server.',
        missing: ['ADBLUEMEDIA_PUBLISHER_ID', 'ADBLUEMEDIA_API_KEY'],
      },
    });
    expect(JSON.stringify(payload)).not.toContain(TEST_API_KEY);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('AdBlueMedia offers function', () => {
  it('rejects non-POST and invalid visitor payloads without calling the provider', async () => {
    const fetchSpy = vi.fn();
    const getResponse = await handleAdBlueMediaOffersRequest(
      request('/api/adbluemedia/offers', { method: 'GET' }),
      { env: TEST_ENV, fetchImpl: fetchSpy as unknown as typeof fetch },
    );
    expect(getResponse.status).toBe(405);
    expect(getResponse.headers.get('allow')).toBe('POST');

    for (const body of [
      { ...OFFERS_BODY, username: 'bad name!' },
      { ...OFFERS_BODY, robloxUserId: 0 },
      { ...OFFERS_BODY, robloxUserId: '1' },
      { ...OFFERS_BODY, selection: { kind: 'reward', id: 'bad id!' } },
      { ...OFFERS_BODY, selection: { kind: 'other', id: 'aurora-gragon' } },
    ]) {
      const response = await handleAdBlueMediaOffersRequest(
        request('/api/adbluemedia/offers', { body }),
        { env: TEST_ENV, fetchImpl: fetchSpy as unknown as typeof fetch },
      );
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe('invalid_request');
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('calls the authorized dtvpp42hfuyb2 feed with server credentials and returns only real normalized fields', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.origin).toBe('https://dtvpp42hfuyb2.cloudfront.net');
      expect(url.pathname).toBe('/public/offers/feed.php');
      expect(url.searchParams.get('user_id')).toBe('123456');
      expect(url.searchParams.get('api_key')).toBe(TEST_API_KEY);
      expect(url.searchParams.get('s1')).toMatch(/^[A-Za-z0-9_-]{20,}$/);
      expect(url.searchParams.get('s2')).toBe('r_aurora-gragon');
      expect(url.searchParams.get('ip')).toBe(SAFE_IP);
      expect(url.searchParams.get('user_agent')).toBe('StealAnEggTest/1.0');
      return jsonResponse([
        ...Array.from({ length: 10 }, (_, index) => feedOffer(index + 1)),
        feedOffer(11, { anchor: 'Unsafe', url: 'javascript:alert(1)' }),
        feedOffer(12, { anchor: 'No anchor', url: 'https://offers.example.test/12' }),
      ]);
    });

    const response = await handleAdBlueMediaOffersRequest(
      request('/api/adbluemedia/offers', { body: OFFERS_BODY }),
      { env: TEST_ENV, now: () => NOW, fetchImpl: fetchMock as unknown as typeof fetch },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const payload = await response.json();
    const bodyText = JSON.stringify(payload);

    // The provider returns up to 10 offers; only valid safe entries are normalized.
    expect(payload.ok).toBe(true);
    expect(payload.offers).toHaveLength(10);
    expect(payload.offers[0]).toMatchObject({
      title: 'Install Offer 1 and play',
      description: 'Complete level 1',
      actionUrl: 'https://offers.example.test/click/1?s1=test',
    });
    expect(payload.offers[0].id).toMatch(/^of_/);
    expect(payload.offers[0].verificationToken.split('.')).toHaveLength(2);
    expect(payload.expiresAt).toBe(new Date((NOW / 1000 + 1800) * 1000).toISOString());
    expect(bodyText).not.toContain(TEST_API_KEY);
    expect(bodyText).not.toContain('javascript:');
    expect(bodyText).not.toContain('api_key');
    expect(payload.offers).toHaveLength(10);
  });

  it('detects the provider Auth error body even when the HTTP status is 200', async () => {
    const fetchMock = vi.fn(async () => new Response('Auth error', { status: 200 }));
    const response = await handleAdBlueMediaOffersRequest(
      request('/api/adbluemedia/offers', { body: OFFERS_BODY }),
      { env: TEST_ENV, now: () => NOW, fetchImpl: fetchMock as unknown as typeof fetch },
    );
    expect(response.status).toBe(502);
    const payload = await response.json();
    expect(payload.error.code).toBe('provider_auth_failed');
    expect(JSON.stringify(payload)).not.toContain(TEST_API_KEY);
  });

  it('relays provider rate limiting with Retry-After and retryAfterSeconds', async () => {
    const fetchMock = vi.fn(async () => jsonResponse('slow down', 429, { 'Retry-After': '17' }));
    const response = await handleAdBlueMediaOffersRequest(
      request('/api/adbluemedia/offers', { body: OFFERS_BODY }),
      { env: TEST_ENV, now: () => NOW, fetchImpl: fetchMock as unknown as typeof fetch },
    );
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('17');
    const payload = await response.json();
    expect(payload.error.code).toBe('rate_limited');
    expect(payload.error.retryAfterSeconds).toBe(17);
  });

  it('rate-limits repeated requests per client IP', async () => {
    const fetchMock = vi.fn(async () => jsonResponse([feedOffer(1)]));
    const options = { env: TEST_ENV, now: () => NOW, fetchImpl: fetchMock as unknown as typeof fetch };
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const response = await handleAdBlueMediaOffersRequest(
        request('/api/adbluemedia/offers', {
          body: OFFERS_BODY,
          headers: { 'x-nf-client-connection-ip': '198.51.100.20' },
        }),
        options,
      );
      expect(response.status).toBe(200);
    }
    const limited = await handleAdBlueMediaOffersRequest(
      request('/api/adbluemedia/offers', {
        body: OFFERS_BODY,
        headers: { 'x-nf-client-connection-ip': '198.51.100.20' },
      }),
      options,
    );
    expect(limited.status).toBe(429);
    expect((await limited.json()).error.code).toBe('rate_limited');
    expect(fetchMock).toHaveBeenCalledTimes(20);
  });
});

describe('AdBlueMedia verification function', () => {
  it('fails closed until a real check2.php lead mapping is confirmed, without polling the provider', async () => {
    const issueFetch = vi.fn(async () => jsonResponse([feedOffer(1), feedOffer(2)]));
    const issued = await issueTokens(issueFetch as unknown as typeof fetch);
    const verifyFetch = vi.fn(async () => jsonResponse('cb([])'));

    const response = await handleAdBlueMediaVerifyRequest(
      request('/api/adbluemedia/verify', {
        body: { sessionToken: issued.sessionToken, offerToken: issued.offers[0].verificationToken },
      }),
      { env: TEST_ENV, now: () => NOW, fetchImpl: verifyFetch as unknown as typeof fetch },
    );
    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe('verification_unavailable');
    expect(verifyFetch).not.toHaveBeenCalled();
  });

  it('rejects tampered, mismatched, and expired tokens before checking leads', async () => {
    const issueFetch = vi.fn(async () => jsonResponse([feedOffer(1), feedOffer(2)]));
    const issued = await issueTokens(issueFetch as unknown as typeof fetch);
    const verifyFetch = vi.fn();

    const tampered = await handleAdBlueMediaVerifyRequest(
      request('/api/adbluemedia/verify', {
        body: {
          sessionToken: `${issued.sessionToken.slice(0, -2)}xx`,
          offerToken: issued.offers[0].verificationToken,
        },
      }),
      { env: TEST_ENV, now: () => NOW, fetchImpl: verifyFetch as unknown as typeof fetch },
    );
    expect(tampered.status).toBe(400);
    expect((await tampered.json()).error.code).toBe('invalid_session');

    // A second offers response creates a different session, so its offer token
    // cannot be combined with the first session token.
    const second = await issueTokens(issueFetch as unknown as typeof fetch);
    const mismatched = await handleAdBlueMediaVerifyRequest(
      request('/api/adbluemedia/verify', {
        body: { sessionToken: issued.sessionToken, offerToken: second.offers[0].verificationToken },
      }),
      { env: TEST_ENV, now: () => NOW, fetchImpl: verifyFetch as unknown as typeof fetch },
    );
    expect(mismatched.status).toBe(400);
    expect((await mismatched.json()).error.code).toBe('invalid_session');

    const expired = await handleAdBlueMediaVerifyRequest(
      request('/api/adbluemedia/verify', {
        body: { sessionToken: issued.sessionToken, offerToken: issued.offers[0].verificationToken },
      }),
      {
        env: TEST_ENV,
        now: () => NOW + 31 * 60 * 1000,
        fetchImpl: verifyFetch as unknown as typeof fetch,
        correlationProfile: CONFIRMED_TEST_PROFILE,
      },
    );
    expect(expired.status).toBe(400);
    expect((await expired.json()).error.code).toBe('invalid_session');
    expect(verifyFetch).not.toHaveBeenCalled();
  });

  it('matches only a correctly signed session, reward, and selected offer against real lead fields', async () => {
    const issued = await issueTokens(
      (async () => jsonResponse([feedOffer('abc123'), feedOffer('def456')])) as unknown as typeof fetch,
    );
    const sessionToken = issued.sessionToken;
    const offer = issued.offers[0];
    const decodedSession = JSON.parse(
      Buffer.from(sessionToken.split('.')[0], 'base64url').toString('utf8'),
    ) as SessionPayload;
    const decodedOffer = JSON.parse(
      Buffer.from(offer.verificationToken.split('.')[0], 'base64url').toString('utf8'),
    ) as OfferTokenPayload;

    const matchingLead = {
      sub1: decodedSession.sid,
      sub2: 'r_aurora-gragon',
      offer_id: 'provider-offer-abc123',
      amount: '0.50',
    };

    const mockVerify = (leads: unknown[]) =>
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input));
        expect(url.origin).toBe('https://dtvpp42hfuyb2.cloudfront.net');
        expect(url.pathname).toBe('/public/external/check2.php');
        expect(url.searchParams.get('user_id')).toBe('123456');
        expect(url.searchParams.get('api_key')).toBe(TEST_API_KEY);
        expect(url.searchParams.get('testing')).toBe('0');
        expect(url.searchParams.get('callback')).toBe('');
        return new Response(`cb(${JSON.stringify(leads)})`, {
          status: 200,
          headers: { 'Content-Type': 'application/javascript' },
        });
      });

    const verifyBody = { sessionToken, offerToken: offer.verificationToken };
    const options = (leads: unknown[]) => ({
      env: TEST_ENV,
      now: () => NOW,
      fetchImpl: mockVerify(leads) as unknown as typeof fetch,
      correlationProfile: CONFIRMED_TEST_PROFILE,
    });

    const completed = await handleAdBlueMediaVerifyRequest(
      request('/api/adbluemedia/verify', { body: verifyBody }),
      options([matchingLead]),
    );
    expect(completed.status).toBe(200);
    expect(completed.headers.get('cache-control')).toBe('no-store');
    const completedPayload = await completed.json();
    expect(completedPayload).toEqual({
      ok: true,
      status: 'completed',
      offerId: offer.id,
      confirmedAt: new Date(NOW).toISOString(),
    });
    expect(JSON.stringify(completedPayload)).not.toContain(TEST_API_KEY);
    expect(JSON.stringify(completedPayload)).not.toContain(decodedSession.sid);

    const mismatchCases: unknown[][] = [
      [],
      [{ ...matchingLead, sub1: 'different-visitor-session' }],
      [{ ...matchingLead, sub2: 'r_titan-zero' }],
      [{ ...matchingLead, offer_id: 'provider-offer-def456' }],
      [{ ...matchingLead, offer_id: undefined }],
      [{ ...matchingLead, sub1: undefined }],
    ];
    for (const leads of mismatchCases) {
      const pending = await handleAdBlueMediaVerifyRequest(
        request('/api/adbluemedia/verify', { body: verifyBody }),
        options(leads),
      );
      expect(pending.status).toBe(200);
      expect(await pending.json()).toEqual({
        ok: true,
        status: 'pending',
        offerId: offer.id,
        confirmedAt: null,
      });
    }

    // A lead attributed to a different visitor or offer never matches this session.
    const decodedSessionTyped = decodedSession as SessionPayload;
    expect(leadMatchesSession([matchingLead], decodedSessionTyped, decodedOffer, CONFIRMED_TEST_PROFILE)).toBe(true);
    expect(
      leadMatchesSession(
        [{ ...matchingLead, sub1: 'someone-else' }],
        decodedSessionTyped,
        decodedOffer,
        CONFIRMED_TEST_PROFILE,
      ),
    ).toBe(false);
    expect(leadMatchesSession([matchingLead], decodedSessionTyped, decodedOffer)).toBe(false);
  });

  it('parses real check2.php JSONP forms without inventing lead fields', () => {
    expect(parseVerificationLeads('//callback empty visitor')).toEqual([]);
    expect(parseVerificationLeads('cb([])')).toEqual([]);
    expect(parseVerificationLeads('cb([{"id":"lead-1","sub1":"session"}])')).toEqual([
      { id: 'lead-1', sub1: 'session' },
    ]);
    expect(() => parseVerificationLeads('Auth error')).toThrowError(AdBlueMediaApiError);
    expect(() => parseVerificationLeads('<html>blocked</html>')).toThrowError(AdBlueMediaApiError);
  });
});

describe('Roblox profile function', () => {
  it('returns a real public profile through the three official endpoints and caches it', async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(url);
      if (url === 'https://users.roblox.com/v1/usernames/users') {
        expect(init?.method).toBe('POST');
        expect(JSON.parse(String(init?.body))).toEqual({ usernames: ['Roblox'], excludeBannedUsers: false });
        return jsonResponse({ data: [{ id: 1, name: 'Roblox', displayName: 'Roblox' }] });
      }
      if (url === 'https://users.roblox.com/v1/users/1') {
        return jsonResponse({
          id: 1,
          name: 'Roblox',
          displayName: 'Roblox',
          hasVerifiedBadge: true,
          isBanned: false,
        });
      }
      if (url.startsWith('https://thumbnails.roblox.com/v1/users/avatar-headshot?')) {
        const parsed = new URL(url);
        expect(parsed.searchParams.get('userIds')).toBe('1');
        expect(parsed.searchParams.get('size')).toBe('150x150');
        expect(parsed.searchParams.get('format')).toBe('Png');
        expect(parsed.searchParams.get('isCircular')).toBe('false');
        return jsonResponse({
          data: [
            {
              targetId: 1,
              state: 'Completed',
              imageUrl: 'https://tr.rbxcdn.com/180DAY-abc/150x150/Png',
            },
          ],
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await robloxHandler(
      new Request('https://steal-an-egg-o9qg.netlify.app/api/roblox/profile?username=Roblox'),
    );
    expect(first.status).toBe(200);
    expect(first.headers.get('cache-control')).toContain('public, max-age=60');
    const payload = await first.json();
    expect(payload).toMatchObject({
      ok: true,
      profile: {
        id: 1,
        username: 'Roblox',
        displayName: 'Roblox',
        avatarUrl: 'https://tr.rbxcdn.com/180DAY-abc/150x150/Png',
        hasVerifiedBadge: true,
        isBanned: false,
      },
    });
    expect(calls).toHaveLength(3);

    const second = await robloxHandler(
      new Request('https://steal-an-egg-o9qg.netlify.app/api/roblox/profile?username=roblox'),
    );
    expect(second.status).toBe(200);
    expect(calls).toHaveLength(3);
  });

  it('rejects invalid usernames, missing users, rate limits and unsafe avatar URLs safely', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const invalid = await robloxHandler(
      new Request('https://steal-an-egg-o9qg.netlify.app/api/roblox/profile?username=bad%20name!'),
    );
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).error.code).toBe('invalid_username');
    expect(fetchSpy).not.toHaveBeenCalled();

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ data: [] })),
    );
    const missing = await robloxHandler(
      new Request('https://steal-an-egg-o9qg.netlify.app/api/roblox/profile?username=MissingUser_404'),
    );
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.code).toBe('not_found');

    resetRobloxProfileCacheForTests();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ errors: [] }, 429, { 'Retry-After': '30' })),
    );
    const limited = await robloxHandler(
      new Request('https://steal-an-egg-o9qg.netlify.app/api/roblox/profile?username=RateLimitedUser'),
    );
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('30');
    expect((await limited.json()).error.code).toBe('rate_limited');

    resetRobloxProfileCacheForTests();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/v1/usernames/users')) {
          return jsonResponse({ data: [{ id: 42, name: 'SafeUser', displayName: 'Safe User' }] });
        }
        if (url.endsWith('/v1/users/42')) {
          return jsonResponse({
            id: 42,
            name: 'SafeUser',
            displayName: 'Safe User',
            hasVerifiedBadge: false,
            isBanned: false,
          });
        }
        return jsonResponse({
          data: [{ targetId: 42, state: 'Completed', imageUrl: 'https://evil.example.test/avatar.png' }],
        });
      }),
    );
    const safe = await robloxHandler(
      new Request('https://steal-an-egg-o9qg.netlify.app/api/roblox/profile?username=SafeUser'),
    );
    expect(safe.status).toBe(200);
    expect((await safe.json()).profile.avatarUrl).toBeNull();
  });
});

describe('provider text decoding', () => {
  it('decodes common HTML entities into plain text and collapses whitespace', () => {
    expect(decodeProviderText('Install&nbsp;the &amp; play &quot;now&quot; &#39;today&#39;')).toBe(
      'Install the & play "now" \'today\'',
    );
  });
});
