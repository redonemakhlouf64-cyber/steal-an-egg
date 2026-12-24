# Steal An Egg Rewards

A modern, responsive, statically prerendered recreation of the **Steal An Egg** reward catalog originally
published at `https://lionrblx.blogspot.com/?m=1` ("Steal An Egg - Exclusive Event Rewards").

- **Live site:** https://steal-an-egg-o9qg.netlify.app
- **GitHub repository:** https://github.com/redonemakhlouf64-cyber/steal-an-egg
- **Netlify project:** `steal-an-egg-o9qg` (site ID `d10cc8c7-427e-4371-a88f-1a83df35ab7d`)
- **Reference:** https://lionrblx.blogspot.com/?m=1

> Fan-made catalog recreation. Not affiliated with Roblox Corporation or the game's developers. Game names,
> artwork and trademarks belong to their respective owners. Reward delivery is **not** available in this build.

## What was built

The reference is a single static Blogger page with 23 rewards (18 pets, 3 trails, 2 eggs), a hero, two private
server cards, search, category pills and an external CPA content locker. This project turns that into a real,
navigable catalog site while keeping the reference's identity, content, order and visual language intact.

### Highlights

- **Reference-faithful catalog** — all 23 rewards in the original order with original names, tags, artwork,
  categories and server IDs; exact source URLs and original files are archived in the repository.
- **Real routing and pages** — home, all rewards, three category pages, 23 item detail pages, private servers
  page and a 404 page (29 indexable routes), all prerendered to static HTML at build time.
- **Working search** — live, URL-backed (`?q=`) token search over names, tags, categories and aliases
  (`Aurora Dragon` → `AURORA GRAGON`), with clear/reset controls and an empty state.
- **Category filtering** — filter pills on the home page, category links on inner pages.
- **Pagination** — 12 rewards per page on `/rewards` and category pages with accessible page controls.
- **Item detail pages** — large WebP artwork, tag, catalogue position, related rewards, and a reserved
  claim panel holding the isolated `ContentLockerPlaceholder`.
- **Private servers** — real Copy ID action (clipboard + live feedback) and a **Join** button that opens an
  accessible dialog containing the reserved placeholder.
- **Content Locker is NOT implemented** — no third-party locker, verification, account collection, fake
  delivery animation or fake live-claim toast. See [docs/CONTENT_LOCKER_INTEGRATION.md](docs/CONTENT_LOCKER_INTEGRATION.md).
- **Design improvements** — desktop layout up to 1200px (reference was a 480px column), 2/3/4-column grid,
  sticky header with mobile drawer, self-hosted Outfit variable font, inline SVG icon set, focus-visible styles,
  skip link, reduced-motion support, loading skeletons and image-error fallbacks.
- **SEO** — per-route titles/descriptions, canonicals, Open Graph/Twitter cards, JSON-LD (`WebSite`,
  `CollectionPage`, `WebPage`, `ItemList`, `BreadcrumbList`), `sitemap.xml`, `robots.txt`, `404.html`.
- **Performance** — fully static HTML/CSS/JS (no server runtime), ~305 KB JS + ~34 KB CSS (uncompressed),
  responsive 320w/640w WebP renditions, lazy loading below the fold, font preload.
- **Security** — strict CSP and security headers in `netlify.toml`; no third-party scripts or remote fonts.
- **Accessibility** — semantic landmarks, one `h1` per page, keyboard-accessible menus/dialogs, ARIA live
  status regions, labelled search and icon buttons, visible focus rings, WCAG-conscious contrast.

## Pages

| Route | Description |
|-------|-------------|
| `/` | Ticker bar, hero card, Active Private Servers, search + filter pills + grouped catalog (all 23 rewards) |
| `/rewards` | Full catalog, 12 per page, search + category links, pagination |
| `/category/pets` | Pets & Event Rewards (18) |
| `/category/trails` | Trails (3) |
| `/category/eggs` | Eggs (2) |
| `/item/:slug` | Detail page for all 23 items — artwork, tag, catalogue position, claim panel, 4 related rewards |
| `/servers` | Private server listings, Copy ID, Join dialog with reserved placeholder |
| `/404` (`404.html`) | Friendly not-found page, served with HTTP 404 for unknown URLs and rendered in-app for unknown items/categories |

## Screenshots of the reference vs. the recreation

| Aspect | Reference | Recreation |
|--------|-----------|------------|
| Width | ~480px single column | Fluid, max 1200px container; 2/3/4-col reward grid |
| Navigation | None | Sticky header, desktop nav, mobile drawer, footer link columns |
| Search | Inline filter | URL-synced live search (`?q=`), clear/reset, empty state, a11y status |
| Categories | Pills scroll in one page | Pills + dedicated category routes with pagination |
| Items | Card + dead claim button | Card linking to a real detail page with artwork, metadata, related items |
| Servers | Join (fake flow) | Copy ID + Join dialog with reserved placeholder |
| SEO | Title only | Per-route meta, canonical, OG/Twitter, JSON-LD, sitemap, robots |
| Delivery / locker | Third-party `lf9beca.js` + fake verification/delivery + fake live-claim toast | Not recreated — isolated placeholder only |
| Fonts | Google Fonts CDN | Self-hosted Outfit variable woff2 |
| Images | Remote hotlinks (i.ibb.co / wikia) | Local WebP renditions (320w/640w) |

## Content notes (preserved reference copy)

The hero strings **"Official Item Distribution Center 2026"**, **"No Password Needed"**, **"Instant Delivery"**,
**"100% Free"**, **"TODAY'S EVENT DROP / REMAINING: 14 ITEMS"**, the ticker **"Server Status: ONLINE
(US-East-1)" / "1,842 Online"**, server badges **"+1 Slot Open"**, capacity **"0 of 1 people max"**, and the
search placeholder are static copy carried over from the reference for fidelity. They are **not** backed by live
counters, delivery, or inventory logic in this build.

No per-item descriptions, stats, lore, prices or release dates existed in the reference and none were invented.

## Getting started

Requires Node.js 22.12+ (tested on Node 24) and npm.

```bash
npm install
npm run dev        # local dev server at http://localhost:5173
npm run build      # client build + SSR build + prerender (29 routes, 404, sitemap, robots)
npm run preview    # preview the production build
npm test           # Vitest + Testing Library (30 tests)
npm run typecheck  # tsc --noEmit
npm run verify:dist
```

### Scripts

| Script | Purpose |
|--------|---------|
| `dev` | Vite dev server |
| `build` | Clean, build client and SSR bundles, prerender every route, write sitemap/robots/404 |
| `build:client` / `build:ssr` | Individual build phases |
| `preview` | Serve `dist/` locally |
| `typecheck` | TypeScript strict check |
| `test` / `test:watch` | Vitest unit and component tests |
| `assets:build` | Rebuild WebP renditions and icons from `reference/assets/originals/` with sharp |
| `verify:dist` | Post-build verification of routes, SEO tags, assets, isolation and bundle sizes |

## Project structure

```text
src/
  App.tsx                      Routes + shared app tree (client & SSR)
  entry-client.tsx             hydrateRoot + BrowserRouter
  entry-server.tsx             renderToString + StaticRouter + head generation
  components/
    layout/                    TickerBar, Header, Footer, Layout, ScrollManager, BackToTop, SeoManager, ErrorBoundary
    ui/                        Icon, RewardImage, SearchBar, CategoryChips, Pagination, EmptyState, Breadcrumbs,
                               PageHero, SectionHeading, ClaimDialog (portal + context)
    home/                      Hero, PrivateServersSection
    rewards/                   RewardCard, RewardGrid, CategoryStrip
    servers/                   ServerCard
    item/                      ClaimPanel
    locker/                    ContentLockerPlaceholder, lockerConfig (isolated, no-op placeholder)
  data/                        catalog.json (authoritative 23-item dataset), catalog.ts, site.ts
  lib/                         rewards.ts (search/filter/paginate), seo.ts, useSeo.ts, a11y.ts
  pages/                       HomePage, RewardsPage, CategoryPage, ItemPage, ServersPage, NotFoundPage
  styles/                      tokens, base, layout, components, pages
  test/                        setup + catalog/seo tests + app interaction tests
  scripts/
    build-images.mjs           sharp pipeline (WebP 320/640, icons)
    prerender.mjs              static route rendering, 404, sitemap, robots
    verify-dist.mjs            build acceptance checks
    clean.mjs                  removes dist/ and .ssr/
public/assets/                 Optimized webp images, logos, icons, Outfit font, manifest
reference/assets/originals/    24 unmodified original images downloaded from the reference
docs/                          Research, asset inventory, locker guide, testing, deployment
netlify.toml                   Build, CSP/security headers, cache policy
```

## SEO

- Every route is written to a real HTML file (`dist/index.html`, `dist/rewards.html`, `dist/item/<slug>.html`, …).
  Netlify's Pretty URLs serves `/rewards` with HTTP 200 and redirects `/rewards/` → `/rewards`, matching the
  canonical URLs.
- Canonical origin comes from `VITE_SITE_URL` (set in `netlify.toml`; default
  `https://steal-an-egg-o9qg.netlify.app`). Change it there if the site moves to a custom domain.
- Unknown paths get `dist/404.html` with HTTP 404 and `noindex,follow`.
- Client-side navigation keeps title, description, canonical, OG/Twitter tags and JSON-LD in sync via `SeoManager`.

## Assets and licensing notes

- All 24 reference images are archived verbatim under `reference/assets/originals/` and converted to
  self-hosted WebP (320w / 640w). Full table with original filenames, sources, dimensions and output sizes:
  [docs/ASSET_INVENTORY.md](docs/ASSET_INVENTORY.md).
- Icons are self-authored SVG; Outfit is self-hosted under the SIL Open Font License 1.1.
- Artwork belongs to its respective owners; this is a non-commercial fan recreation.

## Documentation

- [docs/REFERENCE_RESEARCH.md](docs/REFERENCE_RESEARCH.md) — reference analysis, preserved content, omitted fake flows
- [docs/ASSET_INVENTORY.md](docs/ASSET_INVENTORY.md) — every image, source URL and rendition
- [docs/CONTENT_LOCKER_INTEGRATION.md](docs/CONTENT_LOCKER_INTEGRATION.md) — configuration and integration guide
- [docs/TESTING.md](docs/TESTING.md) — automated and live verification results
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Netlify/GitHub deployment notes and environment
