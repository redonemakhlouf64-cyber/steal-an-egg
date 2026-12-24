import {
  getCategory,
  getCategoryCounts,
  getItemBySlug,
  getItemsByCategory,
  isCategoryId,
  items,
  type CategoryId,
  type CategoryMeta,
  type RewardItem,
} from '../data/catalog';

export const DEFAULT_SITE_URL = 'https://steal-an-egg-o9qg.netlify.app';
export const SITE_NAME = 'Steal An Egg';
export const SEO_SITE_NAME = 'Steal An Egg Rewards';

export interface SeoData {
  title: string;
  description: string;
  /** Root-relative canonical path (no query string, no origin). */
  canonicalPath: string;
  robots: string;
  /** Root-relative image path, or an absolute URL. */
  image: string;
  imageAlt: string;
  imageWidth: number;
  imageHeight: number;
  type: 'website' | 'article';
  /** JSON-LD nodes, combined into a single @graph when rendered. */
  jsonLd: Array<Record<string, unknown>>;
}

export function getSiteUrl(): string {
  const configured = import.meta.env.VITE_SITE_URL;
  const value = typeof configured === 'string' && configured.trim() ? configured.trim() : DEFAULT_SITE_URL;
  return value.replace(/\/+$/, '');
}

export function buildAbsoluteUrl(path: string, siteUrl = getSiteUrl()): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${siteUrl.replace(/\/+$/, '')}${normalizedPath === '/' ? '/' : normalizedPath}`;
}

export function normalizePathname(input: string): string {
  let pathname = (input || '/').split('?')[0].split('#')[0] || '/';
  if (!pathname.startsWith('/')) pathname = `/${pathname}`;
  if (pathname.length > 1) pathname = pathname.replace(/\/+$/, '');
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    // keep the raw pathname when it contains malformed escapes
  }
  return pathname || '/';
}

function webSiteNode(siteUrl: string, description: string): Record<string, unknown> {
  return {
    '@type': 'WebSite',
    '@id': `${siteUrl}/#website`,
    name: SEO_SITE_NAME,
    alternateName: SITE_NAME,
    url: `${siteUrl}/`,
    description,
    inLanguage: 'en',
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${siteUrl}/rewards?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

function itemListNode(
  name: string,
  list: RewardItem[],
  siteUrl: string,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    '@type': 'ItemList',
    name,
    numberOfItems: list.length,
    itemListElement: list.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      url: `${siteUrl}/item/${item.slug}`,
    })),
    ...extra,
  };
}

function categorySeo(category: CategoryMeta, siteUrl: string): SeoData {
  const list = getItemsByCategory(category.id);
  const path = `/category/${category.id}`;
  const title = `${category.label} (${list.length} ${list.length === 1 ? 'Item' : 'Items'}) | ${SITE_NAME}`;
  const sample = list.map((item) => item.name);
  const sampleText =
    sample.length <= 2 ? sample.join(' and ') : `${sample.slice(0, -1).join(', ')} and ${sample[sample.length - 1]}`;
  const finalDescription = `View all ${list.length} ${category.label.toLowerCase()} listed in the ${SITE_NAME} catalog, including ${sampleText}.`;

  return {
    title,
    description: finalDescription,
    canonicalPath: path,
    robots: 'index,follow,max-image-preview:large',
    image: '/assets/logos/steal-an-egg-cover-640.webp',
    imageAlt: 'Steal An Egg cover artwork',
    imageWidth: 640,
    imageHeight: 640,
    type: 'website',
    jsonLd: [
      webSiteNode(siteUrl, finalDescription),
      {
        '@type': 'CollectionPage',
        '@id': `${siteUrl}${path}#webpage`,
        name: title,
        description: finalDescription,
        url: `${siteUrl}${path}`,
        isPartOf: { '@id': `${siteUrl}/#website` },
        mainEntity: itemListNode(category.label, list, siteUrl),
      },
    ],
  };
}

function itemSeo(item: RewardItem, siteUrl: string): SeoData {
  const category = getCategory(item.category)!;
  const path = `/item/${item.slug}`;
  const categoryPath = `/category/${category.id}`;
  const title = `${item.name} – ${category.shortLabel} | ${SITE_NAME}`;
  const tagSentence = item.tag ? ` Tagged “${item.tag}”.` : '';
  const description = `${item.name} is listed in the ${SITE_NAME} ${category.label} catalog.${tagSentence} View artwork, item details and related rewards.`;
  const image = `/assets/images/${item.slug}-640.webp`;
  const pageDescription = `${item.name} – ${category.label} reward in the ${SITE_NAME} catalog.`;

  return {
    title,
    description,
    canonicalPath: path,
    robots: 'index,follow,max-image-preview:large',
    image,
    imageAlt: `${item.name} artwork`,
    imageWidth: 640,
    imageHeight: Math.round((640 * item.height) / item.width),
    type: 'article',
    jsonLd: [
      webSiteNode(siteUrl, `Browse the ${SITE_NAME} event reward catalog.`),
      {
        '@type': 'WebPage',
        '@id': `${siteUrl}${path}#webpage`,
        name: title,
        description,
        url: `${siteUrl}${path}`,
        isPartOf: { '@id': `${siteUrl}/#website` },
        breadcrumb: { '@id': `${siteUrl}${path}#breadcrumb` },
        primaryImageOfPage: {
          '@type': 'ImageObject',
          url: buildAbsoluteUrl(image, siteUrl),
          width: 640,
          height: Math.round((640 * item.height) / item.width),
          caption: item.alt,
        },
        mainEntity: {
          '@type': 'Thing',
          name: item.name,
          description: pageDescription,
          image: buildAbsoluteUrl(image, siteUrl),
          category: category.label,
        },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${siteUrl}${path}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}/` },
          { '@type': 'ListItem', position: 2, name: category.label, item: `${siteUrl}${categoryPath}` },
          { '@type': 'ListItem', position: 3, name: item.name, item: `${siteUrl}${path}` },
        ],
      },
    ],
  };
}

const HOME_DESCRIPTION = `Browse all ${items.length} ${SITE_NAME} event rewards — ${getCategoryCounts().pets} pets, ${getCategoryCounts().trails} trails and ${getCategoryCounts().eggs} eggs. Search the catalog, view item artwork and explore every listing.`;

export function buildSeo(inputPath: string, siteUrl = getSiteUrl()): SeoData {
  const pathname = normalizePathname(inputPath);
  const cleanSiteUrl = siteUrl.replace(/\/+$/, '');
  const counts = getCategoryCounts();

  if (pathname === '/') {
    const title = `${SITE_NAME} – Exclusive Event Rewards & Item Catalog`;
    return {
      title,
      description: HOME_DESCRIPTION,
      canonicalPath: '/',
      robots: 'index,follow,max-image-preview:large',
      image: '/assets/logos/steal-an-egg-cover-640.webp',
      imageAlt: 'Steal An Egg cover artwork',
      imageWidth: 640,
      imageHeight: 640,
      type: 'website',
      jsonLd: [
        webSiteNode(cleanSiteUrl, HOME_DESCRIPTION),
        itemListNode(`${SITE_NAME} reward catalog`, items, cleanSiteUrl, { '@id': `${cleanSiteUrl}/#catalog` }),
      ],
    };
  }

  if (pathname === '/rewards') {
    const title = `All Event Rewards (${items.length} Items) | ${SITE_NAME}`;
    const description = `Browse every ${SITE_NAME} reward in the catalog: ${counts.pets} pets and event rewards, ${counts.trails} trails and ${counts.eggs} eggs. Search, filter by category and open any item for artwork and details.`;
    return {
      title,
      description,
      canonicalPath: '/rewards',
      robots: 'index,follow,max-image-preview:large',
      image: '/assets/logos/steal-an-egg-cover-640.webp',
      imageAlt: 'Steal An Egg cover artwork',
      imageWidth: 640,
      imageHeight: 640,
      type: 'website',
      jsonLd: [
        webSiteNode(cleanSiteUrl, HOME_DESCRIPTION),
        {
          '@type': 'CollectionPage',
          '@id': `${cleanSiteUrl}/rewards#webpage`,
          name: title,
          description,
          url: `${cleanSiteUrl}/rewards`,
          isPartOf: { '@id': `${cleanSiteUrl}/#website` },
          mainEntity: itemListNode('All event rewards', items, cleanSiteUrl),
        },
      ],
    };
  }

  if (pathname.startsWith('/category/')) {
    const id = pathname.slice('/category/'.length);
    if (isCategoryId(id)) return categorySeo(getCategory(id)!, cleanSiteUrl);
  }

  if (pathname.startsWith('/item/')) {
    const slug = pathname.slice('/item/'.length);
    const item = getItemBySlug(slug);
    if (item) return itemSeo(item, cleanSiteUrl);
  }

  if (pathname === '/servers') {
    const title = `Active Private Servers | ${SITE_NAME}`;
    const description = `View the private server listings from the ${SITE_NAME} catalog, including server IDs, slot status and copyable join details.`;
    return {
      title,
      description,
      canonicalPath: '/servers',
      robots: 'index,follow,max-image-preview:large',
      image: '/assets/logos/steal-an-egg-cover-640.webp',
      imageAlt: 'Steal An Egg cover artwork',
      imageWidth: 640,
      imageHeight: 640,
      type: 'website',
      jsonLd: [
        webSiteNode(cleanSiteUrl, HOME_DESCRIPTION),
        {
          '@type': 'CollectionPage',
          '@id': `${cleanSiteUrl}/servers#webpage`,
          name: title,
          description,
          url: `${cleanSiteUrl}/servers`,
          isPartOf: { '@id': `${cleanSiteUrl}/#website` },
          mainEntity: {
            '@type': 'ItemList',
            name: 'Active Private Servers',
            numberOfItems: 2,
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Private Server #1', description: 'Server ID: 2e9a-4f2b' },
              { '@type': 'ListItem', position: 2, name: 'Private Server #2', description: 'Server ID: 57eed-4a9d' },
            ],
          },
        },
      ],
    };
  }

  return {
    title: `Page Not Found | ${SITE_NAME}`,
    description: `The page you were looking for could not be found. Browse the ${SITE_NAME} reward catalog instead.`,
    canonicalPath: '/',
    robots: 'noindex,follow',
    image: '/assets/logos/steal-an-egg-cover-640.webp',
    imageAlt: 'Steal An Egg cover artwork',
    imageWidth: 640,
    imageHeight: 640,
    type: 'website',
    jsonLd: [],
  };
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Server-rendered <head> tags for a route (used by the prerender step). */
export function renderHeadTags(seo: SeoData, siteUrl = getSiteUrl()): string {
  const canonical = buildAbsoluteUrl(seo.canonicalPath, siteUrl);
  const image = buildAbsoluteUrl(seo.image, siteUrl);
  const e = escapeHtml;
  const tags = [
    `<title>${e(seo.title)}</title>`,
    `<meta name="description" content="${e(seo.description)}" />`,
    `<meta name="robots" content="${e(seo.robots)}" />`,
    `<link rel="canonical" href="${e(canonical)}" />`,
    `<meta property="og:site_name" content="${e(SEO_SITE_NAME)}" />`,
    `<meta property="og:type" content="${e(seo.type)}" />`,
    `<meta property="og:title" content="${e(seo.title)}" />`,
    `<meta property="og:description" content="${e(seo.description)}" />`,
    `<meta property="og:url" content="${e(canonical)}" />`,
    `<meta property="og:image" content="${e(image)}" />`,
    `<meta property="og:image:width" content="${seo.imageWidth}" />`,
    `<meta property="og:image:height" content="${seo.imageHeight}" />`,
    `<meta property="og:image:alt" content="${e(seo.imageAlt)}" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${e(seo.title)}" />`,
    `<meta name="twitter:description" content="${e(seo.description)}" />`,
    `<meta name="twitter:image" content="${e(image)}" />`,
    `<meta name="twitter:image:alt" content="${e(seo.imageAlt)}" />`,
  ];
  if (seo.jsonLd.length > 0) {
    const graph = JSON.stringify({ '@context': 'https://schema.org', '@graph': seo.jsonLd }).replace(/</g, '\\u003c');
    tags.push(`<script type="application/ld+json" id="seo-jsonld">${graph}</script>`);
  }
  return tags.join('\n    ');
}

/** All indexable static routes, used for prerendering and the sitemap. */
export function getStaticRoutes(): string[] {
  const categoryRoutes: CategoryId[] = ['pets', 'trails', 'eggs'];
  return [
    '/',
    '/rewards',
    ...categoryRoutes.map((id) => `/category/${id}`),
    '/servers',
    ...items.map((item) => `/item/${item.slug}`),
  ];
}
