import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { ContentLockerPlaceholder, contentLockerConfig } from '../components/locker';
import { items } from '../data/catalog';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('home page', () => {
  it('renders the hero, servers and all 23 catalog rewards', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Steal An Egg' })).toBeInTheDocument();
    expect(screen.getAllByText('Official Item Distribution Center 2026').length).toBeGreaterThan(0);
    expect(screen.getByText("TODAY'S EVENT DROP")).toBeInTheDocument();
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

describe('item detail and claim placeholder', () => {
  it('shows artwork, metadata, the reserved placeholder and related rewards', () => {
    renderAt('/item/aurora-gragon');
    expect(screen.getByRole('heading', { level: 1, name: 'AURORA GRAGON' })).toBeInTheDocument();
    expect(screen.getByText('Catalog #01 of 23')).toBeInTheDocument();
    expect(screen.getByText('Not available yet')).toBeInTheDocument();
    const locker = screen.getByRole('region', { name: 'Content Locker placeholder' });
    expect(locker).toHaveAttribute('data-component', 'ContentLockerPlaceholder');
    expect(within(locker).getByText('Reward delivery is not available yet')).toBeInTheDocument();
    // The item page <article> wraps the page plus 4 related reward cards.
    expect(screen.getAllByRole('article')).toHaveLength(5);
    expect(document.title).toBe('AURORA GRAGON – Pets | Steal An Egg');
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toContain('/item/aurora-gragon');
  });

  it('does not render third-party locker or verification UI anywhere on the page', () => {
    renderAt('/item/aurora-gragon');
    const scripts = Array.from(document.querySelectorAll('script[src]')).map((script) => script.getAttribute('src') ?? '');
    expect(scripts.some((src) => /cloudfront|adbluemedia|lf9beca/i.test(src))).toBe(false);
    expect(screen.queryByText(/ROBLOX VERIFICATION/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByText(/VERIFY & CLAIM ITEM/i)).not.toBeInTheDocument();
  });
});

describe('private servers page and join dialog', () => {
  it('copies a server ID and opens the reserved claim dialog from Join', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    renderAt('/servers');
    expect(screen.getByRole('heading', { level: 1, name: 'Active Private Servers' })).toBeInTheDocument();
    expect(screen.getByText('57eed-4a9d')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Copy server ID 2e9a-4f2b' }));
    expect(writeText).toHaveBeenCalledWith('2e9a-4f2b');

    await user.click(screen.getAllByRole('button', { name: 'Join' })[0]);
    const dialog = screen.getByRole('dialog', { name: 'Private Server #1' });
    expect(within(dialog).getByText('Server ID: 2e9a-4f2b · 0 of 1 people max')).toBeInTheDocument();
    expect(within(dialog).getByRole('region', { name: 'Content Locker placeholder' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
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

describe('ContentLockerPlaceholder configuration', () => {
  it('supports hidden, showMessage, dimensions and position props', () => {
    const { container, rerender } = render(<ContentLockerPlaceholder hidden />);
    expect(container).toBeEmptyDOMElement();

    rerender(<ContentLockerPlaceholder width="420px" height="320px" position="sticky" showMessage={false} />);
    const placeholder = container.querySelector('.locker-placeholder') as HTMLElement;
    expect(placeholder).toBeInTheDocument();
    expect(placeholder).toHaveClass('locker-placeholder--sticky');
    expect(placeholder.style.getPropertyValue('--locker-width')).toBe('420px');
    expect(placeholder.style.getPropertyValue('--locker-height')).toBe('320px');
    expect(placeholder).not.toHaveTextContent(contentLockerConfig.message);
    expect(container.querySelector('.locker-placeholder__body')).toBeNull();

    rerender(<ContentLockerPlaceholder position="overlay" />);
    expect(container.querySelector('.locker-placeholder')).toHaveClass('locker-placeholder--overlay');
  });

  it('ships with the delivery workflow explicitly disabled', () => {
    expect(contentLockerConfig.hidden).toBe(false);
    expect(contentLockerConfig.message).toMatch(/not been configured/i);
    expect(items.length).toBe(23);
  });
});
