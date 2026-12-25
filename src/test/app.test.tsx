import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { clearRobloxProfileCache } from '../lib/roblox';
import { items } from '../data/catalog';
import { jsonResponse, makeOffersResponse, robloxProfileResponse } from './fixtures';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

afterEach(() => {
  clearRobloxProfileCache();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('home page', () => {
  it('renders the compact hero, servers and all 23 catalog rewards', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Steal An Egg' })).toBeInTheDocument();
    expect(screen.getAllByText('Official Item Distribution Center 2026').length).toBeGreaterThan(0);
    expect(screen.getByText("TODAY'S EVENT DROP")).toBeInTheDocument();
    expect(screen.getByTestId('hero-claim')).toHaveTextContent('Claim AURORA GRAGON');
    expect(screen.getByRole('link', { name: /Browse 23 rewards/ })).toHaveAttribute('href', '#reward-catalog');
    expect(screen.getAllByRole('article')).toHaveLength(25); // 23 rewards + 2 servers
    expect(screen.getByText('Private Server #1')).toBeInTheDocument();
    expect(screen.getByText('2e9a-4f2b')).toBeInTheDocument();
    expect(screen.getByText('All 23 rewards.')).toBeInTheDocument();
    // The visitor-facing site no longer links to or mentions the reference website.
    expect(document.body.innerHTML).not.toMatch(/lionrblx|blogspot/i);
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).queryByRole('link', { name: /reference|lionrblx|blogspot/i })).not.toBeInTheDocument();
    expect(within(footer).getByRole('link', { name: 'All Rewards' })).toHaveAttribute('href', '/rewards');
  });

  it('filters rewards live from the search box and shows a helpful empty state', async () => {
    const user = userEvent.setup();
    renderAt('/');
    const search = screen.getByPlaceholderText(/Search rewards/);

    await user.type(search, 'aurora dragon');
    expect(screen.getByText('1 reward match “aurora dragon”.')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(3); // 1 reward + 2 servers
    expect(screen.getByRole('link', { name: 'AURORA GRAGON' })).toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'not-a-real-reward');
    expect(screen.getByText('No rewards found')).toBeInTheDocument();
    expect(screen.queryAllByRole('link', { name: /AURORA GRAGON/ })).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('All 23 rewards.')).toBeInTheDocument();
  });

  it('filters by category chip and resets filters', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('button', { name: 'Trails' }));
    expect(screen.getByText('3 of 23 rewards in Trails.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ALIEN TRAIL' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Eggs' }));
    expect(screen.getByText('2 of 23 rewards in Eggs.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByText('All 23 rewards.')).toBeInTheDocument();
  });
});

describe('rewards and category pages', () => {
  it('paginates all 23 rewards across two pages', async () => {
    const user = userEvent.setup();
    renderAt('/rewards');
    expect(screen.getByRole('heading', { level: 1, name: 'All Event Rewards' })).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(12);
    expect(screen.getByText('Showing 1–12 of 23 rewards')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Page 2' }));
    expect(screen.getAllByRole('article')).toHaveLength(11);
    expect(screen.getByText('Showing 13–23 of 23 rewards')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(screen.getAllByRole('article')).toHaveLength(12);
  });

  it('supports searching within the rewards page', async () => {
    const user = userEvent.setup();
    renderAt('/rewards');
    await user.type(screen.getByPlaceholderText(/Search rewards/), 'alien');
    expect(screen.getByText('2 rewards match “alien”.')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  it('opens a category page with its own items', () => {
    renderAt('/category/trails');
    expect(screen.getByRole('heading', { level: 1, name: 'Trails' })).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'BROCKODILE TREADMILL' })).toBeInTheDocument();
  });

  it('renders the not-found page for unknown categories, items and routes', () => {
    const first = renderAt('/category/unknown');
    expect(screen.getByRole('heading', { name: /find that page/ })).toBeInTheDocument();
    first.unmount();
    const second = renderAt('/item/unknown-reward');
    expect(screen.getByRole('heading', { name: /find that page/ })).toBeInTheDocument();
    second.unmount();
    renderAt('/somewhere-else');
    expect(screen.getByRole('heading', { name: /find that page/ })).toBeInTheDocument();
  });
});

describe('item detail page', () => {
  it('shows artwork, metadata, the claim panel and related rewards', () => {
    renderAt('/item/aurora-gragon');
    expect(screen.getByRole('heading', { level: 1, name: 'AURORA GRAGON' })).toBeInTheDocument();
    expect(screen.getByText('Catalog #01 of 23')).toBeInTheDocument();
    expect(screen.getByText('AdBlueMedia Content Locker')).toBeInTheDocument();
    expect(screen.getByText('Completion is confirmed only by AdBlueMedia.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Claim AURORA GRAGON' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'AdBlueMedia verification' })).not.toBeInTheDocument();
    // The item page <article> wraps the page plus 4 related reward cards.
    expect(screen.getAllByRole('article')).toHaveLength(5);
    expect(document.title).toBe('AURORA GRAGON – Pets | Steal An Egg');
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toContain('/item/aurora-gragon');
  });

  it('does not call any backend or render the locker before opening the popup', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    renderAt('/item/aurora-gragon');
    expect(fetchSpy).not.toHaveBeenCalled();
    const scripts = Array.from(document.querySelectorAll('script[src]')).map((script) => script.getAttribute('src') ?? '');
    expect(scripts.some((src) => /cloudfront|adbluemedia|lf9beca/i.test(src))).toBe(false);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByText(/VERIFY & CLAIM ITEM/i)).not.toBeInTheDocument();
  });
});

describe('claim popup journey', () => {
  it('validates the username, shows the public-profile loading state, confirms the real profile and loads real AdBlueMedia offers', async () => {
    const user = userEvent.setup();
    const robloxLookup = createDeferred<Response>();
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input);
      calls.push({ url, init });
      if (url.startsWith('/api/roblox/profile')) return robloxLookup.promise;
      if (url === '/api/adbluemedia/offers') return jsonResponse(makeOffersResponse(6));
      if (url === '/api/adbluemedia/verify') {
        return jsonResponse({ ok: true, status: 'pending', offerId: 'of_fixture_2', confirmedAt: null });
      }
      return jsonResponse({ ok: false, error: { code: 'not_found', message: 'Not found' } }, 404);
    });
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/');

    const trigger = screen.getByTestId('hero-claim');
    await user.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: 'Claim AURORA GRAGON' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');
    expect(fetchMock).not.toHaveBeenCalled();

    const input = within(dialog).getByLabelText('Roblox username');
    expect(input).toHaveAttribute('placeholder', 'Roblox Username');
    await waitFor(() => expect(input).toHaveFocus());

    // Empty, short and invalid usernames are rejected locally.
    await user.click(within(dialog).getByRole('button', { name: /^Continue$/ }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Enter your Roblox username to continue.');
    expect(input).toHaveAttribute('aria-invalid', 'true');

    await user.type(input, 'ab');
    await user.click(within(dialog).getByRole('button', { name: /^Continue$/ }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Username must be at least 3 characters.');

    await user.clear(input);
    await user.type(input, 'bad name!');
    await user.click(within(dialog).getByRole('button', { name: /^Continue$/ }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Use only letters, numbers and underscores.');
    expect(fetchMock).not.toHaveBeenCalled();

    // Valid username triggers the real lookup and shows a professional loading state.
    await user.clear(input);
    await user.type(input, 'Roblox');
    await user.click(within(dialog).getByRole('button', { name: /^Continue$/ }));
    expect(dialog).toHaveAttribute('data-stage', 'lookup');
    expect(within(dialog).getByRole('heading', { level: 2, name: 'Looking up your Roblox account' })).toBeInTheDocument();
    expect(within(dialog).getByTestId('claim-lookup').querySelector('.roblox-spinner')).toBeInTheDocument();
    expect(within(dialog).getByText('Fetching public Roblox profile')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(calls[0].url).toBe('/api/roblox/profile?username=Roblox');
    expect(calls[0].init?.method).toBe('GET');

    robloxLookup.resolve(jsonResponse(robloxProfileResponse));
    const review = await within(dialog).findByTestId('claim-review');
    expect(dialog).toHaveAttribute('data-stage', 'review');
    expect(within(review).getByRole('heading', { level: 2, name: 'Confirm your Roblox account' })).toBeInTheDocument();
    expect(within(review).getByText('Account found')).toBeInTheDocument();
    expect(within(review).getByText('Roblox', { selector: '.roblox-brand__text' })).toBeInTheDocument();
    expect(within(review).getByText('Roblox username')).toBeInTheDocument();
    expect(within(review).getByText('Roblox', { selector: '.roblox-profile__username' })).toBeInTheDocument();
    expect(within(review).getByText('Display name')).toBeInTheDocument();
    expect(within(review).getByText('Roblox', { selector: 'dd' })).toBeInTheDocument();
    expect(within(review).getByText('Roblox User ID')).toBeInTheDocument();
    expect(within(review).getByText('1', { selector: 'dd' })).toBeInTheDocument();
    const avatar = within(review).getByAltText('Roblox avatar of Roblox');
    expect(avatar).toHaveAttribute('src', 'https://tr.rbxcdn.com/180DAY-abc123/150x150/Png');
    expect(within(review).getByText('Selected item')).toBeInTheDocument();
    expect(within(review).getByText('AURORA GRAGON')).toBeInTheDocument();
    expect(within(review).getByTestId('claim-selected-item').querySelector('img')).toHaveAttribute(
      'src',
      '/assets/images/aurora-gragon-320.webp',
    );

    // VERIFY opens the compact locker stage inside the same centered popup, landing still mounted behind it.
    await user.click(within(review).getByRole('button', { name: /^Verify$/ }));
    await waitFor(() => expect(dialog).toHaveAttribute('data-stage', 'locker'));
    expect(dialog).toHaveAttribute('data-stage', 'locker');
    expect(screen.getByRole('heading', { level: 1, name: 'Steal An Egg' })).toBeInTheDocument();

    // Single top row: real Roblox profile on the left, selected reward artwork/name on the right.
    const identity = dialog.querySelector('[data-component="LockerIdentityRow"]') as HTMLElement;
    expect(identity).toBeInTheDocument();
    const identityProfile = identity.querySelector('.locker-identity__profile') as HTMLElement;
    const identityReward = identity.querySelector('.locker-identity__reward') as HTMLElement;
    expect(within(identityProfile).getByText('Roblox', { selector: '.locker-identity__name' })).toBeInTheDocument();
    expect(identityProfile.querySelector('img')).toHaveAttribute(
      'src',
      'https://tr.rbxcdn.com/180DAY-abc123/150x150/Png',
    );
    expect(identityReward).toHaveAttribute('aria-label', 'Selected reward: AURORA GRAGON');
    expect(within(identityReward).getByText('AURORA GRAGON')).toBeInTheDocument();
    expect(identityReward.querySelector('.locker-identity__art img')).toHaveAttribute(
      'src',
      '/assets/images/aurora-gragon-320.webp',
    );
    expect(identityReward.querySelector('.locker-identity__art-float')).toBeInTheDocument();

    // Exact single instruction and compact layout replace the old heading/stepper/showcase/summary.
    expect(within(dialog).getByText('Complete one offer below to unlock your selected reward.')).toBeInTheDocument();
    expect(dialog.querySelector('[data-component="RewardShowcase"], [data-component="LockerProgress"], .claim-locker-summary')).toBeNull();
    expect(within(dialog).queryByRole('heading', { level: 2, name: 'Unlock Your Reward' })).not.toBeInTheDocument();

    const offersCall = calls.find((call) => call.url === '/api/adbluemedia/offers');
    expect(offersCall).toBeDefined();
    const offersBody = JSON.parse(String(offersCall?.init?.body));
    expect(offersBody).toEqual({
      username: 'Roblox',
      robloxUserId: 1,
      selection: { kind: 'reward', id: 'aurora-gragon' },
    });
    expect(String(offersCall?.init?.body)).not.toContain('api_key');
    expect(String(offersCall?.init?.body)).not.toContain('password');

    // Six offers returned by the API, only four shown; data comes from the response.
    const locker = await within(dialog).findByRole('region', { name: 'AdBlueMedia verification' });
    await waitFor(() => expect(locker).toHaveAttribute('data-state', 'ready'));
    const offerArticles = within(locker).getAllByRole('article');
    expect(offerArticles).toHaveLength(4);
    expect(within(offerArticles[0]).getByText('Provider Offer 1')).toBeInTheDocument();
    expect(within(offerArticles[0]).getByText('Provider conversion 1')).toBeInTheDocument();
    expect(within(offerArticles[0]).getByRole('button', { name: 'Select Offer: Provider Offer 1' })).toBeInTheDocument();
    expect(within(locker).queryByText('Provider Offer 5')).not.toBeInTheDocument();
    const idleStatus = within(locker).getByRole('status');
    expect(idleStatus).toHaveTextContent('Awaiting offer');
    expect(idleStatus).toHaveTextContent('Checks every 15s');
    expect(idleStatus).toHaveTextContent('Select an offer and open it to start completion checks.');

    // Selecting highlights the same row and exposes its provider link inline (no separate panel).
    await user.click(within(offerArticles[1]).getByRole('button', { name: 'Select Offer: Provider Offer 2' }));
    const selectedOffer = within(locker).getByRole('article', { name: 'Provider Offer 2' });
    expect(selectedOffer).toHaveClass('is-selected');
    expect(within(locker).queryByText('Selected Offer')).not.toBeInTheDocument();
    expect(within(locker).getByRole('heading', { level: 4, name: 'Provider Offer 2' })).toBeInTheDocument();
    const openLink = within(selectedOffer).getByRole('link', { name: 'Open Offer: Provider Offer 2' });
    expect(openLink).toHaveAttribute('href', 'https://offers.example.test/click/2');
    expect(openLink).toHaveAttribute('target', '_blank');
    expect(openLink.getAttribute('rel')).toContain('noopener');
    expect(within(locker).getByRole('status')).toHaveTextContent('Awaiting offer');

    // Opening the offer begins polling; opening is NOT completion.
    fireEvent.click(openLink);
    await waitFor(() => {
      const verifyCall = calls.find((call) => call.url === '/api/adbluemedia/verify');
      expect(verifyCall).toBeDefined();
      const verifyBody = JSON.parse(String(verifyCall?.init?.body));
      expect(verifyBody.sessionToken).toBe(`session-token-${'s'.repeat(24)}`);
      expect(verifyBody.offerToken).toBe(`offer-token-2-${'t'.repeat(24)}`);
    });
    await waitFor(() => {
      const checking = within(locker).getByRole('status');
      expect(checking).toHaveTextContent('Checking completion');
      expect(checking).toHaveTextContent('Offer opened. Waiting for AdBlueMedia to confirm completion.');
      expect(checking).toHaveTextContent(/Next check in \d+s|Checking now/);
    });
    expect(within(locker).getByRole('article', { name: 'Provider Offer 2' })).toHaveAttribute('data-completed', 'false');
    expect(within(locker).queryByText('Completed')).not.toBeInTheDocument();

    // Back returns to the username stage with the entered value intact and stops polling.
    await user.click(within(dialog).getByRole('button', { name: 'Change username' }));
    const restoredInput = within(dialog).getByLabelText('Roblox username');
    expect(restoredInput).toHaveValue('Roblox');
    await waitFor(() => expect(restoredInput).toHaveFocus());

    await user.click(within(dialog).getByRole('button', { name: 'Close claim popup' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(document.body.style.overflow).toBe('');
  });

  it('maps a missing Roblox account back to the username stage with the value preserved', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = requestUrl(input);
      if (url.startsWith('/api/roblox/profile')) {
        return jsonResponse(
          { ok: false, error: { code: 'not_found', message: 'Roblox account not found.' } },
          404,
        );
      }
      return jsonResponse({ ok: false, error: { code: 'not_found' } }, 404);
    });
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/');

    await user.click(screen.getByTestId('hero-claim'));
    const dialog = await screen.findByRole('dialog', { name: 'Claim AURORA GRAGON' });
    const input = within(dialog).getByLabelText('Roblox username');
    await user.type(input, 'MissingUser_404');
    await user.click(within(dialog).getByRole('button', { name: /^Continue$/ }));

    await waitFor(() => expect(dialog).toHaveAttribute('data-stage', 'username'));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'No Roblox account was found with that username. Check the spelling and try again.',
    );
    expect(within(dialog).getByLabelText('Roblox username')).toHaveValue('MissingUser_404');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('opens from a reward card and closes with Escape or a backdrop press without calling any API', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    renderAt('/');

    await user.click(screen.getByRole('button', { name: 'Claim TITAN ZERO' }));
    let dialog = await screen.findByRole('dialog', { name: 'Claim TITAN ZERO' });
    expect(within(dialog).getByText('HOT')).toBeInTheDocument();
    expect(within(dialog).getByText('Pets & Event Rewards')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Claim TITAN ZERO' }));
    dialog = await screen.findByRole('dialog', { name: 'Claim TITAN ZERO' });
    fireEvent.pointerDown(document.querySelector('.claim-dialog__overlay') as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // A new open always starts clean.
    await user.click(screen.getByRole('button', { name: 'Claim TITAN ZERO' }));
    const freshDialog = await screen.findByRole('dialog', { name: 'Claim TITAN ZERO' });
    expect(within(freshDialog).getByLabelText('Roblox username')).toHaveValue('');
    expect(freshDialog).toHaveAttribute('data-stage', 'username');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('opens from an item page claim button', async () => {
    const user = userEvent.setup();
    renderAt('/item/aurora-gragon');
    await user.click(screen.getByRole('button', { name: 'Claim AURORA GRAGON' }));
    const dialog = await screen.findByRole('dialog', { name: 'Claim AURORA GRAGON' });
    expect(within(dialog).getByText('Reward claim')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Roblox username')).toBeInTheDocument();
  });
});

describe('private servers page and join flow', () => {
  it('copies a server ID and opens the staged claim popup from Join with reward/server tracking preserved', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input);
      calls.push({ url, init });
      if (url.startsWith('/api/roblox/profile')) return jsonResponse(robloxProfileResponse);
      if (url === '/api/adbluemedia/offers') return jsonResponse(makeOffersResponse(2));
      return jsonResponse({ ok: false, error: { code: 'not_found' } }, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/servers');
    expect(screen.getByRole('heading', { level: 1, name: 'Active Private Servers' })).toBeInTheDocument();
    expect(screen.getByText('57eed-4a9d')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Copy server ID 2e9a-4f2b' }));
    expect(writeText).toHaveBeenCalledWith('2e9a-4f2b');

    await user.click(screen.getByRole('button', { name: 'Join Private Server #1' }));
    const dialog = await screen.findByRole('dialog', { name: 'Join Private Server #1' });
    expect(within(dialog).getByText('Server ID: 2e9a-4f2b · 0 of 1 people max')).toBeInTheDocument();
    expect(within(dialog).queryByRole('region', { name: 'AdBlueMedia verification' })).not.toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Roblox username'), 'Roblox');
    await user.click(within(dialog).getByRole('button', { name: /^Continue$/ }));
    const review = await within(dialog).findByTestId('claim-review');
    expect(within(review).getByText('Selected private server')).toBeInTheDocument();
    expect(within(review).getByText('Private Server #1')).toBeInTheDocument();
    expect(within(review).getByText('Roblox', { selector: '.roblox-profile__username' })).toBeInTheDocument();
    await user.click(within(review).getByRole('button', { name: /^Verify$/ }));
    await waitFor(() => expect(dialog).toHaveAttribute('data-stage', 'locker'));
    const offersCall = calls.find((call) => call.url === '/api/adbluemedia/offers');
    expect(offersCall).toBeDefined();
    expect(JSON.parse(String(offersCall?.init?.body))).toEqual({
      username: 'Roblox',
      robloxUserId: 1,
      selection: { kind: 'server', id: '2e9a-4f2b' },
    });
    const locker = within(dialog).getByRole('region', { name: 'AdBlueMedia verification' });
    await waitFor(() => expect(locker).toHaveAttribute('data-state', 'ready'));
    expect(within(locker).getAllByRole('article')).toHaveLength(2);
    expect(within(dialog).getByText('Complete one offer below to unlock your selected private server.')).toBeInTheDocument();
    const serverIdentity = dialog.querySelector('[data-component="LockerIdentityRow"]') as HTMLElement;
    expect(within(serverIdentity).getByText('Private Server #1')).toBeInTheDocument();
    expect(serverIdentity.querySelector('.locker-identity__reward')).toHaveAttribute(
      'aria-label',
      'Selected server: Private Server #1',
    );
    expect(within(serverIdentity).getByText('Roblox', { selector: '.locker-identity__name' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('navigation and chrome', () => {
  it('opens and closes the mobile navigation menu', async () => {
    const user = userEvent.setup();
    renderAt('/');
    const toggle = screen.getByRole('button', { name: 'Open navigation menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(screen.getByRole('button', { name: 'Close navigation menu' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('navigation', { name: 'Mobile primary' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('navigation', { name: 'Mobile primary' })).not.toBeInTheDocument();
  });

  it('moves focus to the catalog search when the header search button is used on the home page', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('button', { name: 'Search rewards' }));
    expect(screen.getByPlaceholderText(/Search rewards/)).toHaveFocus();
  });

  it('keeps the catalog at 23 rewards', () => {
    expect(items).toHaveLength(23);
  });
});
