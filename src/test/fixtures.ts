export function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

export const ROBLOX_AVATAR_URL = 'https://tr.rbxcdn.com/180DAY-abc123/150x150/Png';

export const robloxProfileResponse = {
  ok: true,
  profile: {
    id: 1,
    username: 'Roblox',
    displayName: 'Roblox',
    avatarUrl: ROBLOX_AVATAR_URL,
    hasVerifiedBadge: true,
    isBanned: false,
  },
  fetchedAt: '2026-12-24T18:00:00.000Z',
};

export interface FixtureOffer {
  id: string;
  title: string;
  description: string;
  actionUrl: string;
  iconUrl: string | null;
  verificationToken: string;
}

export function makeClientOffer(index: number): FixtureOffer {
  return {
    id: `of_fixture_${index}`,
    title: `Provider Offer ${index}`,
    description: `Provider conversion ${index}`,
    actionUrl: `https://offers.example.test/click/${index}`,
    iconUrl: `/api/adbluemedia/icon?t=icon-token-${index}.${'i'.repeat(32)}`,
    verificationToken: `offer-token-${index}-${'t'.repeat(24)}`,
  };
}

export function makeOffersResponse(count = 4, overrides: Record<string, unknown> = {}) {
  return {
    ok: true,
    sessionToken: `session-token-${'s'.repeat(24)}`,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    offers: Array.from({ length: count }, (_, index) => makeClientOffer(index + 1)),
    fetchedAt: new Date().toISOString(),
    ...overrides,
  };
}
