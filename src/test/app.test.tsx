import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import {
  AdnMediaLocker,
  AdnMediaOfferCard,
  AdnMediaVerification,
  ContentLockerIntegration,
  adnMediaConfig,
  getAdnMediaIntegrationState,
  isUsernameValid,
  safeHttpUrl,
  validateUsername,
  type AdnMediaConfig,
  type AdnMediaOffer,
} from '../components/locker';
import { items } from '../data/catalog';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

afterEach(() => {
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
    expect(screen.getByText('Verification not configured')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Claim AURORA GRAGON' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'AdnMedia verification' })).not.toBeInTheDocument();
    // The item page <article> wraps the page plus 4 related reward cards.
    expect(screen.getAllByRole('article')).toHaveLength(5);
    expect(document.title).toBe('AURORA GRAGON – Pets | Steal An Egg');
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toContain('/item/aurora-gragon');
  });

  it('does not load third-party locker scripts or fake verification UI before opening the popup', () => {
    renderAt('/item/aurora-gragon');
    const scripts = Array.from(document.querySelectorAll('script[src]')).map((script) => script.getAttribute('src') ?? '');
    expect(scripts.some((src) => /cloudfront|adbluemedia|lf9beca/i.test(src))).toBe(false);
    expect(screen.queryByText(/ROBLOX VERIFICATION/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByText(/VERIFY & CLAIM ITEM/i)).not.toBeInTheDocument();
  });
});

describe('claim popup journey', () => {
  it('opens from the hero CLAIM button, validates the username and reaches the reserved verification stage', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    renderAt('/');

    const trigger = screen.getByTestId('hero-claim');
    await user.click(trigger);

    const dialog = await screen.findByRole('dialog', { name: 'Claim AURORA GRAGON' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');
    expect(screen.queryByText(/ROBLOX VERIFICATION/i)).not.toBeInTheDocument();

    const input = within(dialog).getByLabelText('Roblox username');
    expect(input).toHaveAttribute('placeholder', 'Roblox Username');
    await waitFor(() => expect(input).toHaveFocus());

    // Empty submit shows a required error and keeps focus in the field.
    await user.click(within(dialog).getByRole('button', { name: /^Continue$/ }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Enter your Roblox username to continue.');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).queryByText('Username must be at least 3 characters.')).not.toBeInTheDocument();

    // Too short.
    await user.type(input, 'ab');
    await user.click(within(dialog).getByRole('button', { name: /^Continue$/ }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Username must be at least 3 characters.');

    // Invalid characters.
    await user.clear(input);
    await user.type(input, 'bad name!');
    await user.click(within(dialog).getByRole('button', { name: /^Continue$/ }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Use only letters, numbers and underscores.');
    expect(within(dialog).queryByText('Confirm your claim')).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('region', { name: 'AdnMedia verification' })).not.toBeInTheDocument();

    // Valid username moves to the confirmation stage: selected item + username.
    await user.clear(input);
    await user.type(input, 'CatalogTester_1');
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /^Continue$/ }));

    expect(dialog).toHaveAttribute('data-stage', 'review');
    const review = within(dialog).getByTestId('claim-review');
    expect(within(review).getByRole('heading', { level: 2, name: 'Confirm your claim' })).toBeInTheDocument();
    expect(within(review).getByText('Selected item')).toBeInTheDocument();
    expect(within(review).getByText('AURORA GRAGON')).toBeInTheDocument();
    expect(within(review).getByText('Roblox username')).toBeInTheDocument();
    expect(within(review).getByText('CatalogTester_1')).toBeInTheDocument();
    expect(review.querySelector('img')).toHaveAttribute('src', '/assets/images/aurora-gragon-320.webp');
    expect(within(dialog).queryByRole('region', { name: 'AdnMedia verification' })).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

    // VERIFY opens the locker stage over the still-mounted landing page.
    await user.click(within(dialog).getByRole('button', { name: /^Verify$/ }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: 'Claiming: AURORA GRAGON' })).toBeInTheDocument(),
    );
    expect(dialog).toHaveAttribute('data-stage', 'locker');
    expect(within(dialog).getByText('CatalogTester_1')).toBeInTheDocument();
    expect(within(dialog).getByText(/Selected item:/)).toHaveTextContent('Selected item: AURORA GRAGON');
    expect(screen.getByRole('heading', { level: 1, name: 'Steal An Egg' })).toBeInTheDocument();

    const locker = within(dialog).getByRole('region', { name: 'AdnMedia verification' });
    expect(locker).toHaveAttribute('data-component', 'ContentLockerIntegration');
    expect(locker).toHaveAttribute('data-state', 'documentation_required');
    expect(within(locker).getByText('Verification not configured')).toBeInTheDocument();
    expect(
      within(locker).getByText(
        'Official AdnMedia integration documentation and field definitions are still required. No offers are loaded and nothing has been verified, unlocked or delivered.',
      ),
    ).toBeInTheDocument();
    expect(within(locker).getByRole('status')).toHaveTextContent('AdnMedia not connected');
    expect(locker.querySelector('script, iframe, form, button, a')).toBeNull();

    // No fabricated progress, anti-bot claim, fake success or network call.
    expect(
      screen.queryByText(/Action Required|TRANSFER HELD|VERIFY & CLAIM ITEM|Ready to deliver|verified successfully/i),
    ).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

    // Back returns to the username stage with the entered value intact.
    await user.click(within(dialog).getByRole('button', { name: 'Change username' }));
    const restoredInput = within(dialog).getByLabelText('Roblox username');
    expect(restoredInput).toHaveValue('CatalogTester_1');
    await waitFor(() => expect(restoredInput).toHaveFocus());

    // Close with the X button; focus returns to the trigger.
    await user.click(within(dialog).getByRole('button', { name: 'Close claim popup' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(document.body.style.overflow).toBe('');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('opens from a reward card and closes with Escape or a backdrop press', async () => {
    const user = userEvent.setup();
    renderAt('/');

    await user.click(screen.getByRole('button', { name: 'Claim TITAN ZERO' }));
    let dialog = await screen.findByRole('dialog', { name: 'Claim TITAN ZERO' });
    expect(within(dialog).getByText('HOT')).toBeInTheDocument();
    expect(within(dialog).getByText('Pets & Event Rewards')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Reopen, enter a username, then close the verification stage with a backdrop press.
    await user.click(screen.getByRole('button', { name: 'Claim TITAN ZERO' }));
    dialog = await screen.findByRole('dialog', { name: 'Claim TITAN ZERO' });
    await user.type(within(dialog).getByLabelText('Roblox username'), 'CatalogTester_1');
    await user.click(within(dialog).getByRole('button', { name: /^Continue$/ }));
    await user.click(within(dialog).getByRole('button', { name: /^Verify$/ }));
    await screen.findByRole('heading', { level: 2, name: 'Claiming: TITAN ZERO' });

    fireEvent.pointerDown(document.querySelector('.claim-dialog__overlay') as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // A new open always starts from the username step again.
    await user.click(screen.getByRole('button', { name: 'Claim TITAN ZERO' }));
    const freshDialog = await screen.findByRole('dialog', { name: 'Claim TITAN ZERO' });
    expect(within(freshDialog).getByLabelText('Roblox username')).toHaveValue('');
    expect(freshDialog).toHaveAttribute('data-stage', 'username');
    expect(within(freshDialog).queryByText('Confirm your claim')).not.toBeInTheDocument();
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
  it('copies a server ID and opens the staged claim popup from Join', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    renderAt('/servers');
    expect(screen.getByRole('heading', { level: 1, name: 'Active Private Servers' })).toBeInTheDocument();
    expect(screen.getByText('57eed-4a9d')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Copy server ID 2e9a-4f2b' }));
    expect(writeText).toHaveBeenCalledWith('2e9a-4f2b');

    await user.click(screen.getByRole('button', { name: 'Join Private Server #1' }));
    const dialog = await screen.findByRole('dialog', { name: 'Join Private Server #1' });
    expect(within(dialog).getByText('Server ID: 2e9a-4f2b · 0 of 1 people max')).toBeInTheDocument();
    expect(within(dialog).queryByRole('region', { name: 'AdnMedia verification' })).not.toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Roblox username'), 'CatalogTester_1');
    await user.click(within(dialog).getByRole('button', { name: /^Continue$/ }));
    const review = within(dialog).getByTestId('claim-review');
    expect(within(review).getByText('Selected private server')).toBeInTheDocument();
    expect(within(review).getByText('Private Server #1')).toBeInTheDocument();
    expect(within(review).getByText('CatalogTester_1')).toBeInTheDocument();
    await user.click(within(review).getByRole('button', { name: /^Verify$/ }));

    await screen.findByRole('heading', { level: 2, name: 'Joining: Private Server #1' });
    const locker = within(dialog).getByRole('region', { name: 'AdnMedia verification' });
    expect(locker).toHaveAttribute('data-component', 'ContentLockerIntegration');
    expect(within(locker).getByText('Verification not configured')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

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
});

const readyConfig: AdnMediaConfig = {
  ...adnMediaConfig,
  officialDocumentation: {
    docsUrl: 'https://docs.example.test/adnmedia',
    integrationMethod: 'adnmedia-js-locker',
    lockerScriptUrl: 'https://cdn.example.test/locker.js',
    offersApiUrl: null,
    verificationCallbackSupported: true,
    verificationSignatureScheme: 'hmac-sha256',
  },
};

function makeOffer(index: number, overrides: Partial<AdnMediaOffer> = {}): AdnMediaOffer {
  return {
    id: `offer-${index}`,
    title: `Provider Offer ${index}`,
    imageUrl: `https://offers.example.test/img/${index}.png`,
    iconUrl: null,
    description: `Provider supplied description ${index}`,
    requirements: `Provider supplied requirement ${index}`,
    estimatedCompletion: `${index + 2} minutes`,
    actionUrl: `https://offers.example.test/action/${index}`,
    ...overrides,
  };
}

describe('ContentLockerIntegration / AdnMedia isolate and configuration', () => {
  const context = { kind: 'reward' as const, name: 'AURORA GRAGON' };

  it('fails closed by default: no scripts, forms, offers, buttons or network access', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    render(<ContentLockerIntegration context={context} />);
    const region = screen.getByRole('region', { name: 'AdnMedia verification' });
    expect(region).toHaveAttribute('data-component', 'ContentLockerIntegration');
    expect(region).toHaveAttribute('data-provider', 'adnmedia');
    expect(region).toHaveAttribute('data-state', 'documentation_required');
    expect(region).toHaveAttribute('data-context', 'reward');
    expect(within(region).getByText('Verification not configured')).toBeInTheDocument();
    expect(within(region).getByRole('status')).toHaveTextContent('AdnMedia not connected');
    expect(within(region).getByText(/Your username stays in this popup only/)).toBeInTheDocument();
    expect(within(region).getByText(/Official AdnMedia content-locker documentation/)).toBeInTheDocument();
    expect(region.querySelector('script, iframe, form, button, a, img')).toBeNull();
    expect(region.querySelector('[data-component="AdnMediaLocker"]')).toBeInTheDocument();
    expect(region.querySelector('[data-component="AdnMediaSelectedOffer"]')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('supports hidden, dimensions and position props', () => {
    const { container, rerender } = render(<ContentLockerIntegration context={context} hidden />);
    expect(container).toBeEmptyDOMElement();

    rerender(<ContentLockerIntegration context={context} width="420px" height="320px" position="sticky" />);
    const region = container.querySelector('.locker-integration') as HTMLElement;
    expect(region).toBeInTheDocument();
    expect(region).toHaveClass('locker-integration--sticky');
    expect(region.style.getPropertyValue('--locker-width')).toBe('420px');
    expect(region.style.getPropertyValue('--locker-height')).toBe('320px');

    rerender(<ContentLockerIntegration context={context} position="overlay" />);
    expect(container.querySelector('.locker-integration')).toHaveClass('locker-integration--overlay');
  });

  it('ships without documentation, provider script or identifier roles and never holds identifier values', () => {
    expect(adnMediaConfig.provider).toBe('adnmedia');
    expect(adnMediaConfig.officialDocumentation).toEqual({
      docsUrl: null,
      integrationMethod: null,
      lockerScriptUrl: null,
      offersApiUrl: null,
      verificationCallbackSupported: null,
      verificationSignatureScheme: null,
    });
    expect(adnMediaConfig.identifiers.identifier1).toEqual({
      envVar: 'ADNMEDIA_IDENTIFIER_1',
      role: null,
      clientSafe: null,
    });
    expect(adnMediaConfig.identifiers.identifier2).toEqual({
      envVar: 'ADNMEDIA_IDENTIFIER_2',
      role: null,
      clientSafe: null,
    });
    expect(JSON.stringify(adnMediaConfig)).not.toMatch(/[0-9a-f]{20,}/);
    expect(getAdnMediaIntegrationState()).toBe('documentation_required');
    expect(
      getAdnMediaIntegrationState({
        ...readyConfig,
        officialDocumentation: { ...readyConfig.officialDocumentation, lockerScriptUrl: null, offersApiUrl: null },
      }),
    ).toBe('configuration_missing');
    expect(getAdnMediaIntegrationState(readyConfig)).toBe('ready');
    expect(items.length).toBe(23);
  });

  it('renders exactly four provider offers simultaneously when four are supplied, with no filler', () => {
    const offers = [1, 2, 3, 4].map((index) => makeOffer(index));
    const { container } = render(
      <ContentLockerIntegration context={context} config={readyConfig} offers={offers} verification="idle" />,
    );
    const region = container.querySelector('.locker-integration') as HTMLElement;
    expect(region).toHaveAttribute('data-state', 'ready');
    expect(region.querySelector('[data-component="AdnMediaLocker"]')).toHaveAttribute('data-state', 'ready');
    expect(within(region).getAllByRole('article')).toHaveLength(4);
    expect(within(region).getByRole('list', { name: 'Available offers' })).toBeInTheDocument();
    for (const offer of offers) {
      expect(within(region).getByText(offer.title)).toBeInTheDocument();
      expect(within(region).getByText(`Provider supplied description ${offer.id.slice(-1)}`)).toBeInTheDocument();
      expect(within(region).getByText(offer.requirements, { exact: false })).toBeInTheDocument();
      expect(within(region).getByText(offer.estimatedCompletion as string)).toBeInTheDocument();
    }
    expect(region.querySelectorAll('img').length).toBe(4);
    for (const image of region.querySelectorAll('img')) {
      expect(image).toHaveAttribute('src', expect.stringMatching(/^https:\/\/offers\.example\.test\/img\//));
      expect(image).toHaveAttribute('alt', '');
    }
    // Pending integration copy is gone and nothing claims completion.
    expect(within(region).queryByText('Verification not configured')).not.toBeInTheDocument();
    expect(within(region).getByRole('status')).toHaveAttribute('data-state', 'idle');
    expect(within(region).queryByText(/confirmed completion/i)).not.toBeInTheDocument();
  });

  it('shows only the offers available when fewer than four are supplied', () => {
    const offers = [1, 2].map((index) => makeOffer(index));
    render(<ContentLockerIntegration context={context} config={readyConfig} offers={offers} />);
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.queryByText('Provider Offer 3')).not.toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('selects an offer, presents it at the top and exposes only safe official action links', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onOpen = vi.fn();
    const offers = [1, 2, 3, 4].map((index) => makeOffer(index));
    const { container } = render(
      <AdnMediaLocker context={context} config={readyConfig} offers={offers} onSelectOffer={onSelect} onOpenOffer={onOpen} />,
    );

    expect(container.querySelector('[data-component="AdnMediaSelectedOffer"]')).toBeNull();
    const selectButtons = screen.getAllByRole('button', { name: /^Select offer:/ });
    expect(selectButtons).toHaveLength(4);
    await user.click(selectButtons[1]);
    expect(onSelect).toHaveBeenCalledWith(offers[1]);

    const selected = container.querySelector('[data-component="AdnMediaSelectedOffer"]') as HTMLElement;
    expect(selected).toBeInTheDocument();
    expect(within(selected).getByRole('heading', { level: 3, name: 'Provider Offer 2' })).toBeInTheDocument();
    expect(within(selected).getByText(/Next step: open the official offer/)).toBeInTheDocument();

    const cards = screen.getAllByRole('article');
    expect(cards[1]).toHaveClass('is-selected');
    expect(cards[1]).toHaveAttribute('data-selected', 'true');
    expect(cards[0]).toHaveAttribute('data-selected', 'false');

    const action = within(cards[1]).getByRole('link', { name: 'Open official offer: Provider Offer 2' });
    expect(action).toHaveAttribute('href', 'https://offers.example.test/action/2');
    expect(action).toHaveAttribute('target', '_blank');
    expect(action.getAttribute('rel')).toContain('noopener');
    await user.click(action);
    expect(onOpen).toHaveBeenCalledWith(offers[1]);

    // Other offers remain accessible and selectable.
    await user.click(within(cards[2]).getByRole('button', { name: 'Select offer: Provider Offer 3' }));
    expect(screen.getAllByRole('article')[2]).toHaveClass('is-selected');
  });

  it('blocks unsafe or missing offer URLs and shows the action as unavailable', () => {
    const safe = makeOffer(1, { actionUrl: 'javascript:alert(1)' });
    const missing = makeOffer(2, { actionUrl: null });
    render(
      <>
        <AdnMediaOfferCard offer={safe} selected onSelect={() => undefined} />
        <AdnMediaOfferCard offer={missing} selected onSelect={() => undefined} />
      </>,
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Offer link unavailable' })).toHaveLength(2);
    for (const button of screen.getAllByRole('button', { name: 'Offer link unavailable' })) {
      expect(button).toBeDisabled();
    }
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('data:text/html,<p>x</p>')).toBeNull();
    expect(safeHttpUrl('https://offers.example.test/a')).toBe('https://offers.example.test/a');
    expect(safeHttpUrl(null)).toBeNull();
  });

  it('presents verification strictly from the state supplied by the integration layer', () => {
    const { rerender } = render(<AdnMediaVerification state="idle" />);
    const status = () => screen.getByRole('status');
    expect(status()).toHaveAttribute('data-state', 'idle');
    expect(status()).toHaveTextContent('Offers are not marked complete until AdnMedia confirms completion.');

    rerender(<AdnMediaVerification state="awaiting_completion" offerTitle="Provider Offer 2" />);
    expect(status()).toHaveAttribute('data-state', 'awaiting_completion');
    expect(status()).toHaveTextContent('Provider Offer 2');
    expect(status()).toHaveTextContent(/Waiting for AdnMedia to confirm completion/);

    rerender(<AdnMediaVerification state="pending" />);
    expect(status()).toHaveTextContent(/Pending verification/);

    rerender(<AdnMediaVerification state="failed" />);
    expect(status()).toHaveTextContent(/did not confirm completion/);

    rerender(<AdnMediaVerification state="completed" offerTitle="Provider Offer 2" />);
    expect(status()).toHaveAttribute('data-state', 'completed');
    expect(status()).toHaveTextContent('AdnMedia confirmed completion of the selected offer.');
  });

  it('validates Roblox-style usernames without sending anything', () => {
    expect(validateUsername('')).toEqual({ ok: false, error: 'Enter your Roblox username to continue.' });
    expect(validateUsername('   ')).toEqual({ ok: false, error: 'Enter your Roblox username to continue.' });
    expect(validateUsername('ab')).toEqual({ ok: false, error: 'Username must be at least 3 characters.' });
    expect(validateUsername('a'.repeat(21))).toEqual({ ok: false, error: 'Username must be 20 characters or fewer.' });
    expect(validateUsername('bad name!')).toEqual({ ok: false, error: 'Use only letters, numbers and underscores.' });
    expect(validateUsername('  CatalogTester_1  ')).toEqual({ ok: true, value: 'CatalogTester_1' });
    expect(isUsernameValid('CatalogTester_1')).toBe(true);
    expect(isUsernameValid('no')).toBe(false);
  });
});
