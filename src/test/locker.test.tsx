import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AdBlueMediaOfferCard } from '../components/locker/AdBlueMediaOfferCard';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AdBlueMediaLocker,
  AdBlueMediaVerification,
  ContentLockerIntegration,
  LockerIdentityRow,
  adBlueMediaConfig,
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
  it('shows a compact loading state, hides third-party markup and renders only four real provider offers', async () => {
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
    expect(within(region).getByRole('status')).toHaveTextContent('Loading offers…');
    expect(screen.getByText('Loading offers…')).toBeInTheDocument();
    expect(screen.getByText('Fetching current offers for this visit.')).toBeInTheDocument();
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
    const offerIcons = region.querySelectorAll<HTMLImageElement>('.adn-offer__icon');
    expect(offerIcons).toHaveLength(4);
    for (const icon of offerIcons) {
      expect(icon).toHaveAttribute('src', expect.stringMatching(/^\/api\/adbluemedia\/icon\?t=/));
      expect(icon).toHaveAttribute('width', '36');
      expect(icon).toHaveAttribute('height', '36');
      expect(icon).toHaveAttribute('loading', 'lazy');
      expect(icon).toHaveAttribute('decoding', 'async');
    }
    expect(within(region).queryByText('Provider Offer 5')).not.toBeInTheDocument();
    expect(within(region).queryByText('Provider Offer 6')).not.toBeInTheDocument();
    const status = within(region).getByRole('status');
    expect(status).toHaveAttribute('data-state', 'idle');
    expect(status).toHaveTextContent('Awaiting offer');
    expect(status).toHaveTextContent('Checks every 15s');
    expect(status).toHaveTextContent('Select an offer and open it to start completion checks.');
    // Compact locker: no old progress stepper, showcase or selected-offer panel.
    expect(region.querySelector('[data-component="LockerProgress"]')).toBeNull();
    expect(region.querySelector('[data-component="RewardShowcase"]')).toBeNull();
    expect(region.querySelector('[data-component="AdBlueMediaSelectedOffer"]')).toBeNull();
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
      await within(region).findByText('No eligible AdBlueMedia offers are available right now. Please try again later.'),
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
          // Hold the confirming response briefly so the pending UI can be observed.
          await new Promise((resolve) => setTimeout(resolve, 120));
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
    expect(within(region).getByRole('status')).toHaveTextContent('Awaiting offer');
    // Exact sentence is rendered by the dialog header, not duplicated in the locker.
    expect(within(region).queryByText(/Complete one offer below/)).not.toBeInTheDocument();

    await userEvent
      .setup()
      .click(within(offerArticles[0]).getByRole('button', { name: 'Select Offer: Provider Offer 1' }));
    // Selection stays inside the same row: highlight + inline Open link, no separate summary panel.
    expect(offerArticles[0]).toHaveClass('is-selected');
    expect(within(region).queryByText('Selected Offer')).not.toBeInTheDocument();
    const openLink = within(offerArticles[0]).getByRole('link', { name: 'Open Offer: Provider Offer 1' });
    expect(openLink).toHaveAttribute('href', 'https://offers.example.test/click/1');
    expect(offerArticles[0].querySelector('.adn-offer__selected-mark')).toBeInTheDocument();

    // Opening the offer starts real checks; the first pending response must not unlock.
    fireEvent.click(openLink);
    await waitFor(() => expect(verifyCalls).toBe(1));
    expect(verifyBodies[0]).toEqual({
      sessionToken: `session-token-${'s'.repeat(24)}`,
      offerToken: `offer-token-1-${'t'.repeat(24)}`,
    });
    await waitFor(() =>
      expect(within(region).getByRole('status')).toHaveTextContent(
        'Offer opened. Waiting for AdBlueMedia to confirm completion.',
      ),
    );
    expect(within(region).getByRole('status')).toHaveAttribute('data-state', 'awaiting_completion');
    expect(within(region).getByRole('article', { name: 'Provider Offer 1' })).toHaveAttribute('data-completed', 'false');

    await waitFor(() => expect(verifyCalls).toBe(2), { timeout: 1500 });
    await waitFor(() => expect(within(region).getByRole('status')).toHaveAttribute('data-state', 'completed'));
    expect(within(region).getByRole('status')).toHaveTextContent('Completion confirmed');
    expect(within(region).getByRole('status')).toHaveTextContent(
      'AdBlueMedia confirmed completion for this visit.',
    );
    expect(within(region).getByRole('article', { name: 'Provider Offer 1' })).toHaveAttribute('data-completed', 'true');
    expect(within(region).getAllByText('Completed').length).toBeGreaterThan(0);

    // Polling stops after confirmed completion.
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(verifyCalls).toBe(2);
  });

  it('shows a real countdown to the next scheduled backend poll, never a fake timer', async () => {
    const verifyCalls = { count: 0 };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = requestUrl(input);
        if (url === '/api/adbluemedia/offers') return jsonResponse(makeOffersResponse(1));
        if (url === '/api/adbluemedia/verify') {
          verifyCalls.count += 1;
          return jsonResponse({ ok: true, status: 'pending', offerId: 'of_fixture_1', confirmedAt: null });
        }
        throw new Error(`Unexpected URL: ${url}`);
      }),
    );
    const slowPollConfig: AdBlueMediaConfig = {
      ...adBlueMediaConfig,
      officialDocumentation: { ...adBlueMediaConfig.officialDocumentation, verificationPollIntervalMs: 600 },
    };

    render(<ContentLockerIntegration context={context} config={slowPollConfig} />);
    const region = screen.getByRole('region', { name: 'AdBlueMedia verification' });
    await waitFor(() => expect(region).toHaveAttribute('data-state', 'ready'));
    await userEvent.setup().click(within(region).getByRole('button', { name: 'Select Offer: Provider Offer 1' }));
    fireEvent.click(within(region).getByRole('link', { name: 'Open Offer: Provider Offer 1' }));

    await waitFor(() => expect(verifyCalls.count).toBe(1));
    await waitFor(() => {
      const status = within(region).getByRole('status');
      expect(status).toHaveAttribute('data-state', 'awaiting_completion');
      expect(status).toHaveTextContent('Checking completion');
      expect(status).toHaveTextContent('Next check in 1s');
      expect(status).toHaveAttribute('data-next-check');
    });
    await waitFor(() => expect(verifyCalls.count).toBeGreaterThanOrEqual(2), { timeout: 1800 });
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
    const status = within(region).getByRole('status');
    expect(status).toHaveTextContent('Not confirmed');
    expect(status).toHaveTextContent('Verification unavailable');
    expect(status).toHaveTextContent('Completion confirmation is not enabled yet');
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
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
  });

  it('shows the provider-supplied app artwork on the left and falls back cleanly when an icon fails', () => {
    const withIcon: AdBlueMediaOffer = { ...makeClientOffer(1), iconUrl: '/api/adbluemedia/icon?t=icon-token-1.' + 'i'.repeat(32) };
    const { rerender, container } = render(
      <AdBlueMediaOfferCard offer={withIcon} selected={false} onSelect={() => undefined} />,
    );
    const card = container.querySelector('[data-component="AdBlueMediaOfferCard"]') as HTMLElement;
    expect(card).toHaveAttribute('data-offer-artwork', 'provider');
    const media = card.querySelector('.adn-offer__media') as HTMLElement;
    const img = media.querySelector('img.adn-offer__icon') as HTMLImageElement;
    expect(media.firstElementChild).toBe(img);
    expect(img).toHaveAttribute('src', withIcon.iconUrl);
    expect(img).toHaveAttribute('referrerpolicy', 'no-referrer');

    fireEvent.error(img);
    expect(card).toHaveAttribute('data-offer-artwork', 'fallback');
    expect(media.querySelector('img')).toBeNull();
    expect(media.querySelector('.adn-offer__media-fallback svg')).toBeInTheDocument();

    const noIcon: AdBlueMediaOffer = { ...makeClientOffer(2), iconUrl: null };
    rerender(<AdBlueMediaOfferCard offer={noIcon} selected={false} onSelect={() => undefined} />);
    expect(container.querySelector('[data-component="AdBlueMediaOfferCard"]')).toHaveAttribute('data-offer-artwork', 'fallback');
    expect(container.querySelector('.adn-offer__media-fallback svg')).toBeInTheDocument();
  });

  it('renders one compact timer line strictly from the supplied verification state', () => {
    const { rerender } = render(<AdBlueMediaVerification state="idle" />);
    const status = () => screen.getByRole('status');
    expect(status()).toHaveAttribute('data-state', 'idle');
    expect(status()).toHaveTextContent('Awaiting offer');
    expect(status()).toHaveTextContent('Checks every 15s');
    expect(status()).toHaveTextContent('Select an offer and open it to start completion checks.');
    expect(status().querySelector('svg')).toBeInTheDocument();

    rerender(<AdBlueMediaVerification state="awaiting_completion" secondsToNextCheck={12} />);
    expect(status()).toHaveAttribute('data-state', 'awaiting_completion');
    expect(status()).toHaveTextContent('Checking completion');
    expect(status()).toHaveTextContent('Next check in 12s');
    expect(status()).toHaveTextContent('Offer opened. Waiting for AdBlueMedia to confirm completion.');

    rerender(<AdBlueMediaVerification state="pending" secondsToNextCheck={3} />);
    expect(status()).toHaveTextContent('Checking completion');
    expect(status()).toHaveTextContent('Next check in 3s');
    expect(status()).toHaveTextContent('AdBlueMedia has not confirmed completion yet.');

    rerender(<AdBlueMediaVerification state="failed" message="Lead correlation is not verified." />);
    expect(status()).toHaveTextContent('Not confirmed');
    expect(status()).toHaveTextContent('Verification unavailable');
    expect(status()).toHaveTextContent('Lead correlation is not verified.');

    rerender(<AdBlueMediaVerification state="completed" />);
    expect(status()).toHaveAttribute('data-state', 'completed');
    expect(status()).toHaveTextContent('Completion confirmed');
    expect(status()).toHaveTextContent('Verified by provider');
    expect(status()).toHaveTextContent('AdBlueMedia confirmed completion for this visit.');
  });

  it('keeps the Roblox fixture helper and profile fixture consistent', () => {
    expect(robloxProfileResponse.profile.username).toBe('Roblox');
  });
});

describe('LockerIdentityRow', () => {
  it('shows the real Roblox profile on the left and selected reward artwork/name on the right', () => {
    const { container } = render(
      <LockerIdentityRow
        kind="reward"
        name="PUMPKIN GOLEM"
        image="/assets/images/pumpkin-golem-320.webp"
        username="Roblox"
        avatarUrl="https://tr.rbxcdn.com/180DAY-abc123/150x150/Png"
      />,
    );
    const row = container.querySelector('[data-component="LockerIdentityRow"]') as HTMLElement;
    expect(row).toHaveAttribute('data-kind', 'reward');
    const profile = row.querySelector('.locker-identity__profile') as HTMLElement;
    const reward = row.querySelector('.locker-identity__reward') as HTMLElement;
    expect(within(profile).getByText('Roblox', { selector: '.locker-identity__meta' })).toBeInTheDocument();
    expect(within(profile).getByText('Roblox', { selector: '.locker-identity__name' })).toBeInTheDocument();
    expect(profile.querySelector('.locker-identity__avatar img')).toHaveAttribute(
      'src',
      'https://tr.rbxcdn.com/180DAY-abc123/150x150/Png',
    );
    expect(reward).toHaveAttribute('aria-label', 'Selected reward: PUMPKIN GOLEM');
    expect(within(reward).getByText('PUMPKIN GOLEM')).toBeInTheDocument();
    const art = reward.querySelector('.locker-identity__art');
    expect(art?.querySelector('.locker-identity__art-float img')).toHaveAttribute(
      'src',
      '/assets/images/pumpkin-golem-320.webp',
    );
    const thread = row.querySelector('[data-component="RewardTransferThread"]') as SVGSVGElement;
    expect(thread).toBeInTheDocument();
    expect(thread.querySelector('.locker-thread__base')).toHaveAttribute('d', 'M 300 10 C 232 1, 68 1, 0 10');
    expect(thread.querySelector('.locker-thread__pulse')).toHaveAttribute('pathLength', '100');
    expect(thread).toHaveAttribute('aria-hidden', 'true');
    // No old oversized showcase, progress or delivery claims.
    expect(row).not.toHaveTextContent(/waiting|delivered|granted|unlock/i);
    expect(container.querySelector('[data-component="LockerProgress"], [data-component="RewardShowcase"]')).toBeNull();
  });

  it('renders the selected server fallback without inventing artwork when no image exists', () => {
    const { container } = render(
      <LockerIdentityRow kind="server" name="Private Server #1" image={null} username="Roblox" avatarUrl={null} />,
    );
    const reward = container.querySelector('.locker-identity__reward') as HTMLElement;
    expect(reward).toHaveAttribute('aria-label', 'Selected server: Private Server #1');
    expect(within(reward).getByText('Private Server #1')).toBeInTheDocument();
    expect(reward.querySelector('img')).toBeNull();
    expect(reward.querySelector('.locker-identity__art-fallback svg')).toBeInTheDocument();
    expect(container.querySelector('.locker-identity__avatar svg')).toBeInTheDocument();
  });
});
