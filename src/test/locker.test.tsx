import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AdBlueMediaLocker,
  AdBlueMediaVerification,
  ContentLockerIntegration,
  RewardShowcase,
  adBlueMediaConfig,
  rewardTierFor,
  getAdBlueMediaIntegrationState,
  isUsernameValid,
  safeHttpUrl,
  validateUsername,
  type AdBlueMediaConfig,
  type AdBlueMediaOffer,
} from '../components/locker';
import { jsonResponse, makeClientOffer, makeOffersResponse, robloxProfileResponse } from './fixtures';

const context = {
  kind: 'reward' as const,
  name: 'AURORA GRAGON',
  selectionId: 'aurora-gragon',
  username: 'Roblox',
  robloxUserId: 1,
};

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const readyConfig: AdBlueMediaConfig = {
  ...adBlueMediaConfig,
  officialDocumentation: {
    ...adBlueMediaConfig.officialDocumentation,
    verificationPollIntervalMs: 20,
  },
};

describe('AdBlueMedia configuration', () => {
  it('is configured for the documented provider without containing any secret value', () => {
    expect(adBlueMediaConfig.provider).toBe('adbluemedia');
    expect(getAdBlueMediaIntegrationState()).toBe('ready');
    expect(adBlueMediaConfig.officialDocumentation.offersApiUrl).toBe('/api/adbluemedia/offers');
    expect(adBlueMediaConfig.officialDocumentation.verificationApiUrl).toBe('/api/adbluemedia/verify');
    // Direct provider endpoints never enter the client bundle.
    expect(JSON.stringify(adBlueMediaConfig)).not.toContain('cloudfront');
    expect(adBlueMediaConfig.officialDocumentation.verificationPollIntervalMs).toBe(15000);
    expect(adBlueMediaConfig.identifiers.publisherId).toMatchObject({
      envVar: 'ADBLUEMEDIA_PUBLISHER_ID',
      clientSafe: false,
    });
    expect(adBlueMediaConfig.identifiers.apiKey).toMatchObject({
      envVar: 'ADBLUEMEDIA_API_KEY',
      clientSafe: false,
    });
    expect(JSON.stringify(adBlueMediaConfig)).not.toMatch(/[0-9a-f]{20,}/);
    expect(
      getAdBlueMediaIntegrationState({
        ...adBlueMediaConfig,
        officialDocumentation: { ...adBlueMediaConfig.officialDocumentation, offersApiUrl: '' },
      }),
    ).toBe('configuration_missing');
  });

  it('validates Roblox usernames and only allows http(s) offer URLs without embedded credentials', () => {
    expect(validateUsername('')).toEqual({ ok: false, error: 'Enter your Roblox username to continue.' });
    expect(validateUsername('   ')).toEqual({ ok: false, error: 'Enter your Roblox username to continue.' });
    expect(validateUsername('ab')).toEqual({ ok: false, error: 'Username must be at least 3 characters.' });
    expect(validateUsername('a'.repeat(21))).toEqual({ ok: false, error: 'Username must be 20 characters or fewer.' });
    expect(validateUsername('bad name!')).toEqual({ ok: false, error: 'Use only letters, numbers and underscores.' });
    expect(validateUsername('  Roblox  ')).toEqual({ ok: true, value: 'Roblox' });
    expect(isUsernameValid('Roblox')).toBe(true);
    expect(isUsernameValid('no')).toBe(false);

    expect(safeHttpUrl('https://offers.example.test/a')).toBe('https://offers.example.test/a');
    expect(safeHttpUrl('http://offers.example.test/a')).toBe('http://offers.example.test/a');
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('data:text/html,<p>x</p>')).toBeNull();
    expect(safeHttpUrl('https://user:pass@offers.example.test/a')).toBeNull();
    expect(safeHttpUrl(null)).toBeNull();
  });
});

describe('ContentLockerIntegration / AdBlueMedia real offer flow', () => {
  it('shows a loading state, hides third-party markup and renders only four real provider offers', async () => {
    let resolveOffers!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      resolveOffers = resolve;
    });
    const fetchMock = vi.fn(() => pending);
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(<ContentLockerIntegration context={context} />);
    const region = screen.getByRole('region', { name: 'AdBlueMedia verification' });
    expect(region).toHaveAttribute('data-provider', 'adbluemedia');
    expect(region).toHaveAttribute('data-state', 'loading');
    expect(region).toHaveAttribute('data-component', 'ContentLockerIntegration');
    expect(within(region).getByRole('status')).toHaveTextContent('Loading eligible offers');
    expect(screen.getByText('Loading eligible offers')).toBeInTheDocument();
    expect(screen.getByText('Fetching current offers for this visit from AdBlueMedia.')).toBeInTheDocument();
    expect(container.querySelectorAll('.adn-loading__card')).toHaveLength(4);
    expect(container.querySelector('script, iframe, form')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [endpoint, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(endpoint).toBe('/api/adbluemedia/offers');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      username: 'Roblox',
      robloxUserId: 1,
      selection: { kind: 'reward', id: 'aurora-gragon' },
    });

    resolveOffers(jsonResponse(makeOffersResponse(6)));
    await waitFor(() => expect(region).toHaveAttribute('data-state', 'ready'));
    expect(within(region).getAllByRole('article')).toHaveLength(4);
    for (const [index, offer] of Array.from({ length: 4 }, (_, i) => makeClientOffer(i + 1)).entries()) {
      expect(within(region).getByRole('heading', { level: 4, name: offer.title })).toBeInTheDocument();
      expect(within(region).getByText(offer.description)).toBeInTheDocument();
      if (index > 0) expect(within(region).queryByText(`Provider Offer ${index + 5}`)).not.toBeInTheDocument();
    }
    expect(within(region).queryByText('Provider Offer 5')).not.toBeInTheDocument();
    expect(within(region).queryByText('Provider Offer 6')).not.toBeInTheDocument();
    expect(within(region).getByRole('status')).toHaveAttribute('data-state', 'idle');
    expect(within(region).getByRole('status')).toHaveTextContent(
      'Nothing is marked complete until AdBlueMedia confirms completion for this visit.',
    );
  });

  it('shows an honest empty state when the provider returns no eligible offers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        expect(requestUrl(input)).toBe('/api/adbluemedia/offers');
        return jsonResponse(makeOffersResponse(0));
      }),
    );
    render(<ContentLockerIntegration context={context} />);
    const region = screen.getByRole('region', { name: 'AdBlueMedia verification' });
    expect(
      await within(region).findByText('No eligible AdBlueMedia offers are currently available. Please try again later.'),
    ).toBeInTheDocument();
    expect(within(region).queryByRole('article')).not.toBeInTheDocument();
    expect(within(region).queryByRole('status')).not.toBeInTheDocument();
  });

  it('fails closed when server configuration is missing and exposes no offers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(
          {
            ok: false,
            error: {
              code: 'configuration_missing',
              message: 'AdBlueMedia publisher configuration is missing on the server.',
              missing: ['ADBLUEMEDIA_PUBLISHER_ID'],
            },
          },
          503,
        ),
      ),
    );
    render(<ContentLockerIntegration context={context} />);
    const region = screen.getByRole('region', { name: 'AdBlueMedia verification' });
    await waitFor(() => expect(region).toHaveAttribute('data-state', 'error'));
    expect(within(region).getByRole('alert')).toHaveTextContent('AdBlueMedia locker not configured');
    expect(within(region).getByText(/server-side AdBlueMedia publisher settings are missing/)).toBeInTheDocument();
    expect(within(region).queryByRole('article')).not.toBeInTheDocument();
    expect(within(region).queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('shows an unavailable state and retries the real request when the visitor asks', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        attempts += 1;
        if (attempts === 1) {
          return jsonResponse(
            { ok: false, error: { code: 'provider_unavailable', message: 'AdBlueMedia did not respond.' } },
            504,
          );
        }
        return jsonResponse(makeOffersResponse(1));
      }),
    );
    render(<ContentLockerIntegration context={context} />);
    const region = screen.getByRole('region', { name: 'AdBlueMedia verification' });
    await waitFor(() => expect(region).toHaveAttribute('data-state', 'error'));
    expect(within(region).getByRole('alert')).toHaveTextContent('AdBlueMedia is temporarily unavailable');
    await user.click(within(region).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(region).toHaveAttribute('data-state', 'ready'));
    expect(within(region).getAllByRole('article')).toHaveLength(1);
    expect(attempts).toBe(2);
  });

  it('only marks an offer complete after backend verification confirms a real lead', async () => {
    const verifyBodies: unknown[] = [];
    let verifyCalls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = requestUrl(input);
        if (url === '/api/adbluemedia/offers') return jsonResponse(makeOffersResponse(2));
        if (url === '/api/adbluemedia/verify') {
          verifyCalls += 1;
          verifyBodies.push(JSON.parse(String(init?.body)));
          if (verifyCalls === 1) {
            return jsonResponse({ ok: true, status: 'pending', offerId: 'of_fixture_1', confirmedAt: null });
          }
          return jsonResponse({
            ok: true,
            status: 'completed',
            offerId: 'of_fixture_1',
            confirmedAt: '2026-12-24T18:10:00.000Z',
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      }),
    );

    render(<ContentLockerIntegration context={context} config={readyConfig} />);
    const region = screen.getByRole('region', { name: 'AdBlueMedia verification' });
    await waitFor(() => expect(region).toHaveAttribute('data-state', 'ready'));

    const offerArticles = within(region).getAllByRole('article');
    expect(offerArticles[0]).toHaveAttribute('data-completed', 'false');
    expect(within(region).getByRole('status')).toHaveTextContent('Nothing is marked complete');

    await userEvent.setup().click(within(offerArticles[0]).getByRole('button', { name: 'Select Offer: Provider Offer 1' }));
    const openLink = within(region).getByRole('link', { name: 'Open Offer: Provider Offer 1' });
    expect(openLink).toHaveAttribute('href', 'https://offers.example.test/click/1');
    expect(within(offerArticles[0]).getAllByText('Selected')[0]).toBeInTheDocument();

    // Opening the offer starts real checks; the first pending response must not unlock.
    fireEvent.click(openLink);
    await waitFor(() => expect(verifyCalls).toBe(1));
    expect(verifyBodies[0]).toEqual({
      sessionToken: `session-token-${'s'.repeat(24)}`,
      offerToken: `offer-token-1-${'t'.repeat(24)}`,
    });
    await waitFor(() =>
      expect(within(region).getByRole('status')).toHaveTextContent('Offer opened. Waiting for AdBlueMedia to confirm completion'),
    );
    expect(within(region).getByRole('article', { name: 'Provider Offer 1' })).toHaveAttribute('data-completed', 'false');

    await waitFor(() => expect(verifyCalls).toBe(2), { timeout: 1500 });
    await waitFor(() => expect(within(region).getByRole('status')).toHaveAttribute('data-state', 'completed'));
    expect(within(region).getByRole('status')).toHaveTextContent(
      'AdBlueMedia confirmed completion of the selected offer for this visit.',
    );
    expect(within(region).getByRole('article', { name: 'Provider Offer 1' })).toHaveAttribute('data-completed', 'true');
    expect(within(region).getAllByText('Completed').length).toBeGreaterThan(0);

    // Polling stops after confirmed completion.
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(verifyCalls).toBe(2);
  });

  it('never reports completion when lead correlation is not yet confirmed by the server', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = requestUrl(input);
        if (url === '/api/adbluemedia/offers') return jsonResponse(makeOffersResponse(1));
        if (url === '/api/adbluemedia/verify') {
          return jsonResponse(
            {
              ok: false,
              error: {
                code: 'verification_unavailable',
                message: 'Lead correlation has not been confirmed against a real check2.php sample.',
              },
            },
            503,
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      }),
    );

    render(<ContentLockerIntegration context={context} />);
    const region = screen.getByRole('region', { name: 'AdBlueMedia verification' });
    await waitFor(() => expect(region).toHaveAttribute('data-state', 'ready'));
    await user.click(within(region).getByRole('button', { name: 'Select Offer: Provider Offer 1' }));
    fireEvent.click(within(region).getByRole('link', { name: 'Open Offer: Provider Offer 1' }));

    await waitFor(() => expect(within(region).getByRole('status')).toHaveAttribute('data-state', 'failed'));
    expect(within(region).getByRole('status')).toHaveTextContent(
      'Completion confirmation is not enabled yet because AdBlueMedia lead correlation has not been verified.',
    );
    expect(within(region).getByRole('article', { name: 'Provider Offer 1' })).toHaveAttribute('data-completed', 'false');
    expect(within(region).queryByText('Completed')).not.toBeInTheDocument();
  });

  it('does not call the backend when the Roblox profile or selection is missing', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    render(
      <ContentLockerIntegration
        context={{ kind: 'reward', name: 'AURORA GRAGON', selectionId: 'aurora-gragon' }}
      />,
    );
    const region = screen.getByRole('region', { name: 'AdBlueMedia verification' });
    expect(region).toHaveAttribute('data-state', 'error');
    expect(within(region).getByRole('alert')).toHaveTextContent('AdBlueMedia is temporarily unavailable');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('AdBlueMedia presentational pieces', () => {
  it('blocks an unsafe action URL and shows the unavailable action instead of a link', () => {
    const unsafe: AdBlueMediaOffer = { ...makeClientOffer(1), actionUrl: 'javascript:alert(1)' };
    render(
      <AdBlueMediaLocker
        context={context}
        offers={[unsafe]}
        selectedOfferId={unsafe.id}
        verification="idle"
        onSelectOffer={() => undefined}
      />,
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Offer link unavailable' })).toBeDisabled();
  });

  it('renders status strictly from the supplied verification state', () => {
    const { rerender } = render(<AdBlueMediaVerification state="idle" />);
    const status = () => screen.getByRole('status');
    expect(status()).toHaveAttribute('data-state', 'idle');
    expect(status()).toHaveTextContent('Nothing is marked complete until AdBlueMedia confirms completion');

    rerender(<AdBlueMediaVerification state="awaiting_completion" offerTitle="Provider Offer 2" />);
    expect(status()).toHaveAttribute('data-state', 'awaiting_completion');
    expect(status()).toHaveTextContent('Provider Offer 2');
    expect(status()).toHaveTextContent(/Waiting for AdBlueMedia to confirm completion/);

    rerender(<AdBlueMediaVerification state="pending" />);
    expect(status()).toHaveTextContent('AdBlueMedia has not confirmed completion yet. Verification is still pending.');

    rerender(<AdBlueMediaVerification state="failed" />);
    expect(status()).toHaveTextContent(/did not confirm completion/);

    rerender(<AdBlueMediaVerification state="completed" offerTitle="Provider Offer 2" />);
    expect(status()).toHaveAttribute('data-state', 'completed');
    expect(status()).toHaveTextContent('AdBlueMedia confirmed completion of the selected offer for this visit.');
  });

  it('keeps the Roblox fixture helper and profile fixture consistent', () => {
    expect(robloxProfileResponse.profile.username).toBe('Roblox');
  });
});

describe('RewardShowcase', () => {
  it('presents the exact selected reward artwork, tag, category and waiting copy', () => {
    render(
      <RewardShowcase
        kind="reward"
        name="PUMPKIN GOLEM"
        selectionId="pumpkin-golem"
        image="/assets/images/pumpkin-golem-320.webp"
        tag="SPECIAL"
        detail="Pets"
      />,
    );
    const showcase = screen.getByRole('region', { name: 'Selected Reward: PUMPKIN GOLEM' });
    expect(showcase).toHaveAttribute('data-component', 'RewardShowcase');
    expect(showcase).toHaveAttribute('data-tier', 'epic');
    expect(showcase).toHaveTextContent('Selected Reward');
    expect(showcase).toHaveTextContent('PUMPKIN GOLEM');
    expect(showcase).toHaveTextContent('SPECIAL');
    expect(showcase).toHaveTextContent('Pets');
    expect(showcase).toHaveTextContent('Your reward is waiting!');
    expect(showcase).toHaveTextContent('Complete an offer below to unlock it.');
    expect(within(showcase).getByRole('img', { name: 'PUMPKIN GOLEM artwork' })).toHaveAttribute(
      'src',
      '/assets/images/pumpkin-golem-320.webp',
    );
    expect(showcase.querySelectorAll('.reward-showcase__particle').length).toBeGreaterThanOrEqual(4);
    expect(showcase).not.toHaveTextContent(/delivered|granted|added to your account/i);
  });

  it('renders a different selected reward and a server fallback from the same component', () => {
    const { rerender } = render(
      <RewardShowcase
        kind="reward"
        name="TITAN ZERO"
        selectionId="titan-zero"
        image="/assets/images/titan-zero-320.webp"
        tag="HOT"
        detail="Pets"
      />,
    );
    let showcase = screen.getByRole('region', { name: 'Selected Reward: TITAN ZERO' });
    expect(showcase).toHaveAttribute('data-tier', 'epic');
    expect(within(showcase).getByRole('img')).toHaveAttribute('src', '/assets/images/titan-zero-320.webp');

    rerender(
      <RewardShowcase
        kind="server"
        name="Private Server #1"
        selectionId="2e9a-4f2b"
        image={null}
        detail="Server ID: 2e9a-4f2b · 0 of 1 people max"
      />,
    );
    showcase = screen.getByRole('region', { name: 'Selected Server: Private Server #1' });
    expect(showcase).toHaveAttribute('data-kind', 'server');
    expect(showcase).toHaveAttribute('data-tier', 'server');
    expect(showcase).toHaveTextContent('Your private server is waiting!');
    expect(showcase).toHaveTextContent('2e9a-4f2b');
    expect(within(showcase).queryByRole('img')).not.toBeInTheDocument();
  });

  it('derives visual tiers only from the existing reward tag', () => {
    expect(rewardTierFor('MYTHIC')).toBe('mythic');
    expect(rewardTierFor('ONLY 1 LEFT')).toBe('mythic');
    expect(rewardTierFor('EXCLUSIVE')).toBe('legendary');
    expect(rewardTierFor('LIMITED')).toBe('legendary');
    expect(rewardTierFor('HOT')).toBe('epic');
    expect(rewardTierFor('SPECIAL')).toBe('epic');
    expect(rewardTierFor('NEW DROP')).toBe('uncommon');
    expect(rewardTierFor(null)).toBe('standard');
    expect(rewardTierFor('SPECIAL', 'server')).toBe('server');
  });
});
