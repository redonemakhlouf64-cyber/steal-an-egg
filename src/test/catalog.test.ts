import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  categories,
  getCategoryCounts,
  getItemsByCategory,
  getRelatedItems,
  items,
  privateServers,
} from '../data/catalog';
import {
  filterRewards,
  getPageList,
  normalizeSearchText,
  paginate,
  parsePageParam,
  PAGE_SIZE,
} from '../lib/rewards';
import { buildSeo, getStaticRoutes, normalizePathname, renderHeadTags } from '../lib/seo';
import { SITE_URL_PLACEHOLDER } from './seoFixture';

describe('catalog integrity', () => {
  it('contains the 23 reference rewards in the original order', () => {
    expect(items).toHaveLength(23);
    expect(items.map((item) => item.order)).toEqual(Array.from({ length: 23 }, (_, index) => index + 1));
    expect(items[0].name).toBe('AURORA GRAGON');
    expect(items[22].name).toBe('World Burner Egg');
  });

  it('keeps the reference category split: 18 pets, 3 trails, 2 eggs', () => {
    expect(getCategoryCounts()).toEqual({ pets: 18, trails: 3, eggs: 2 });
    expect(getItemsByCategory('pets')).toHaveLength(18);
    expect(getItemsByCategory('trails').map((item) => item.name)).toEqual([
      'BROCKODILE TREADMILL',
      'ALIEN TREADMILL',
      'ALIEN TRAIL',
    ]);
    expect(getItemsByCategory('eggs').map((item) => item.name)).toEqual(['ArchAngel Egg', 'World Burner Egg']);
    expect(categories.map((category) => category.label)).toEqual(['Pets & Event Rewards', 'Trails', 'Eggs']);
  });

  it('has unique slugs, artwork metadata and source URLs for every item', () => {
    const slugs = new Set(items.map((item) => item.slug));
    expect(slugs.size).toBe(items.length);
    for (const item of items) {
      expect(item.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(item.name.length).toBeGreaterThan(0);
      expect(item.alt.length).toBeGreaterThan(0);
      expect(item.sourceUrl).toMatch(/^https:\/\//);
      expect(item.originalFilename).toMatch(/\.(png|jpe?g|webp)$/i);
      expect(item.width).toBeGreaterThan(0);
      expect(item.height).toBeGreaterThan(0);
    }
  });

  it('ships both optimized WebP renditions for every reward plus the cover and icon', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const item of items) {
      expect(existsSync(path.join(publicDir, `assets/images/${item.slug}-320.webp`))).toBe(true);
      expect(existsSync(path.join(publicDir, `assets/images/${item.slug}-640.webp`))).toBe(true);
    }
    expect(existsSync(path.join(publicDir, 'assets/logos/steal-an-egg-cover-320.webp'))).toBe(true);
    expect(existsSync(path.join(publicDir, 'assets/logos/steal-an-egg-cover-640.webp'))).toBe(true);
    expect(existsSync(path.join(publicDir, 'assets/icons/icon.svg'))).toBe(true);
    expect(existsSync(path.join(publicDir, 'assets/fonts/outfit-latin-wght.woff2'))).toBe(true);
  });

  it('keeps the two private server listings with their original IDs', () => {
    expect(privateServers.map((server) => server.serverId)).toEqual(['2e9a-4f2b', '57eed-4a9d']);
    expect(privateServers.map((server) => server.name)).toEqual(['Private Server #1', 'Private Server #2']);
  });

  it('offers same-category related items without repeating the current item', () => {
    const egg = items.find((item) => item.slug === 'archangel-egg')!;
    const related = getRelatedItems(egg, 4);
    expect(related).toHaveLength(1);
    expect(related[0].slug).toBe('world-burner-egg');
    const dragon = items.find((item) => item.slug === 'aurora-gragon')!;
    expect(getRelatedItems(dragon, 4)).toHaveLength(4);
    expect(getRelatedItems(dragon, 4).every((item) => item.slug !== dragon.slug)).toBe(true);
  });
});

describe('search, filter and pagination helpers', () => {
  it('normalizes case, punctuation and whitespace', () => {
    expect(normalizeSearchText('  Aurora   GRAGON!! ')).toBe('aurora gragon');
  });

  it('matches names, tags, categories and hidden aliases', () => {
    expect(filterRewards(items, { query: 'aurora dragon' }).map((item) => item.slug)).toEqual(['aurora-gragon']);
    expect(filterRewards(items, { query: 'NEW DROP' }).map((item) => item.slug)).toEqual([
      'aurora-gragon',
      'brockodile-treadmill',
    ]);
    expect(filterRewards(items, { query: 'eggs' }).map((item) => item.slug)).toEqual(['archangel-egg', 'world-burner-egg']);
    expect(filterRewards(items, { query: 'titan' }).map((item) => item.slug)).toEqual(['titan-zero']);
    expect(filterRewards(items, { query: 'zzzz' })).toEqual([]);
    expect(filterRewards(items, { query: '   ' })).toHaveLength(items.length);
  });

  it('filters by category and combines it with the query', () => {
    expect(filterRewards(items, { category: 'trails' })).toHaveLength(3);
    expect(filterRewards(items, { category: 'pets', query: 'pumpkin' }).map((item) => item.name)).toEqual([
      'PUMPKIN KING',
      'VOIDSEER PUMPKIN',
      'PUMPKIN GOLEM',
    ]);
    expect(filterRewards(items, { category: 'eggs', query: 'alien' })).toEqual([]);
  });

  it('paginates 12 rewards per page and clamps out-of-range pages', () => {
    expect(PAGE_SIZE).toBe(12);
    const first = paginate(items, 1);
    expect(first.items).toHaveLength(12);
    expect(first.totalPages).toBe(2);
    expect(first.startIndex).toBe(1);
    expect(first.endIndex).toBe(12);
    expect(first.hasPrevious).toBe(false);
    expect(first.hasNext).toBe(true);

    const second = paginate(items, 2);
    expect(second.items).toHaveLength(11);
    expect(second.startIndex).toBe(13);
    expect(second.endIndex).toBe(23);
    expect(second.hasPrevious).toBe(true);
    expect(second.hasNext).toBe(false);

    expect(paginate(items, 99).page).toBe(2);
    expect(paginate(items, -3).page).toBe(1);
    expect(paginate([], 5).page).toBe(1);
    expect(paginate([], 5).items).toEqual([]);
  });

  it('parses page params safely', () => {
    expect(parsePageParam('2')).toBe(2);
    expect(parsePageParam(null)).toBe(1);
    expect(parsePageParam('abc')).toBe(1);
    expect(parsePageParam('0')).toBe(1);
    expect(parsePageParam('-4')).toBe(1);
  });

  it('builds compact page lists', () => {
    expect(getPageList(1, 1)).toEqual([1]);
    expect(getPageList(2, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getPageList(1, 10)).toEqual([1, 2, 'ellipsis', 10]);
    expect(getPageList(5, 10)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
    expect(getPageList(10, 10)).toEqual([1, 'ellipsis', 9, 10]);
  });
});

describe('SEO metadata', () => {
  const site = SITE_URL_PLACEHOLDER;

  it('lists 29 indexable routes (home, rewards, 3 categories, servers, 23 items)', () => {
    const routes = getStaticRoutes();
    expect(routes).toHaveLength(29);
    expect(new Set(routes).size).toBe(29);
    expect(routes).toContain('/item/aurora-gragon');
    expect(routes).toContain('/category/eggs');
  });

  it('produces unique titles and self-referencing canonicals for every route', () => {
    const titles = new Set<string>();
    for (const route of getStaticRoutes()) {
      const seo = buildSeo(route, site);
      titles.add(seo.title);
      expect(seo.description.length).toBeGreaterThan(40);
      expect(seo.canonicalPath).toBe(route);
      expect(seo.robots).toMatch(/^index,follow/);
      expect(seo.jsonLd.length).toBeGreaterThan(0);
      expect(seo.image.startsWith('/assets/')).toBe(true);
    }
    expect(titles.size).toBe(29);
  });

  it('marks unknown paths as noindex and keeps the client and server rules in sync', () => {
    const seo = buildSeo('/item/not-a-real-reward', site);
    expect(seo.title).toBe('Page Not Found | Steal An Egg');
    expect(seo.robots).toBe('noindex,follow');
    expect(seo.jsonLd).toEqual([]);
    expect(normalizePathname('/rewards/?q=x#y')).toBe('/rewards');
    expect(normalizePathname('category/pets/')).toBe('/category/pets');
  });

  it('renders escaped head tags with canonical, Open Graph, Twitter and JSON-LD', () => {
    const seo = buildSeo('/item/aurora-gragon', site);
    const head = renderHeadTags(seo, site);
    expect(head).toContain(`<link rel="canonical" href="${site}/item/aurora-gragon" />`);
    expect(head).toContain('<meta property="og:type" content="article" />');
    expect(head).toContain(`<meta property="og:image" content="${site}/assets/images/aurora-gragon-640.webp" />`);
    expect(head).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(head).toContain('application/ld+json');
    expect(head).toContain('BreadcrumbList');
    const json = head.match(/<script type="application\/ld\+json" id="seo-jsonld">(.*?)<\/script>/)?.[1];
    expect(json).toBeTruthy();
    expect(() => JSON.parse(json!)).not.toThrow();
  });
});
