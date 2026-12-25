# Steal An Egg Rewards

A modern, responsive, statically prerendered recreation of the **Steal An Egg** reward catalog ("Steal An Egg - Exclusive Event Rewards").

- **Live site:** https://steal-an-egg-o9qg.netlify.app
- **GitHub repository:** https://github.com/redonemakhlouf64-cyber/steal-an-egg
- **Netlify project:** `steal-an-egg-o9qg` (site ID `d10cc8c7-427e-4371-a88f-1a83df35ab7d`)

> Fan-made catalog recreation. Not affiliated with Roblox Corporation or the game's developers. Game names,
> artwork and trademarks belong to their respective owners. The reward flow uses real public Roblox profile
> lookups and real AdBlueMedia offers through same-origin Netlify Functions. Completion verification is
> **fail-closed** until an authorized `check2.php` lead response confirms the correlation fields — nothing is
> marked complete or delivered on a click alone (see
> [docs/CONTENT_LOCKER_INTEGRATION.md](docs/CONTENT_LOCKER_INTEGRATION.md)).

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
- **Item detail pages** — large WebP artwork, tag, catalogue position, related rewards, and a claim panel with
  a working `Claim <name>` button; informational status chip only, no inline locker.
- **Private servers** — real Copy ID action (clipboard + live feedback) and a **Join** button that opens the
  same accessible claim popup.
- **Claim popup flow** — one centered, mobile-first modal owned by `ClaimDialogProvider`:
  **CLAIM → Roblox username (validated) → real public Roblox lookup + profile confirmation (avatar, username,
  display name, User ID) → VERIFY → AdBlueMedia Content Locker**. The landing stays mounted and visible behind
  the overlay; X / Escape / backdrop close it and restore focus. No redirects.
- **Real Roblox profile lookup** — `GET /api/roblox/profile` Netlify Function proxies the official Roblox
  username, user and avatar-headshot endpoints (no CORS in Roblox responses), caches for 5 minutes, coalesces
  in-flight requests and handles not-found, invalid, rate-limited, unavailable and missing-avatar cases safely.
  No password, `.ROBLOSECURITY` cookie or private account data is ever requested.
- **AdBlueMedia Content Locker** — `ContentLockerIntegration` calls same-origin `POST /api/adbluemedia/offers`
  (server-only Publisher User ID + Offers API key) and displays up to four **real** offers from the
  `dtvpp42hfuyb2.cloudfront.net` feed using provider `anchor`, `conversion` and `url`. The Content Locker is
  one compact, centered mobile popup (340–370px wide, capped at 85dvh) over the visible landing page: a single
  top row pairs the real Roblox avatar/username on the left with the actual selected reward artwork/name on
  the right (subtle CSS float/pickup, disabled under `prefers-reduced-motion`), followed by the exact sentence
  `Complete one offer below to unlock your selected reward.`, 58–62px offer rows with inline select/open
  actions (no separate selected-offer panel), and one compact timer line directly below the offers. Opening an
  offer starts real 15-second `POST /api/adbluemedia/verify` polling with a genuine countdown; completion is
  shown only when the server correlates a real `check2.php` lead with the signed visitor session, selected
  reward/server and selected offer. That field mapping is not confirmed yet, so verification intentionally
  returns `verification_unavailable` and the UI reports that completion confirmation is not enabled — no fake
  unlock, timer, delivery claim or click-alone success. See
  [docs/CONTENT_LOCKER_INTEGRATION.md](docs/CONTENT_LOCKER_INTEGRATION.md).
- **Nest & Turf visual identity** — the former cyan/violet-on-navy palette was replaced everywhere with warm
  charcoal/obsidian surfaces, egg-shell copper-gold primary actions, muted turf emerald success/claim actions,
  terracotta errors and warm ivory ink. Tokens live in `src/styles/tokens.css`; `src/styles/redesign.css`
  provides the editorial hero with real cover art, category-coded reward cards, the restrained neutral
  single-screen locker (charcoal surfaces, emerald accents, minimal gold) and consistent dialog/navigation
  styling. No purple-blue gradients, neon stacks or third-party design
  packages were added. Responsive desktop layout up to 1180px, sticky header with mobile drawer, self-hosted
  Outfit variable font, inline SVG icon set, focus-visible styles, skip link, reduced-motion support, loading
  skeletons and image-error fallbacks are preserved. Legacy token names remain as aliases only. See
  [docs/DESIGN_REDESIGN.md](docs/DESIGN_REDESIGN.md) for palette, researched design skills and adoption notes.
- **SEO** — per-route titles/descriptions, canonicals, Open Graph/Twitter cards, JSON-LD (`WebSite`,
  `CollectionPage`, `WebPage`, `ItemList`, `BreadcrumbList`), `sitemap.xml`, `robots.txt`, `404.html`.
- **Performance** — prerendered static HTML/CSS/JS plus three small Netlify Functions (Roblox proxy and two
  AdBlueMedia endpoints), ~338 KB JS + ~69 KB CSS (uncompressed), responsive 320w/640w WebP renditions, lazy
  loading below the fold, font preload.
- **Security** — strict CSP and security headers in `netlify.toml`; no third-party scripts, remote fonts or
  direct provider endpoints in the browser; secrets only in server-side Netlify environment variables.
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
| `/item/:slug` | Detail page for all 23 items — artwork, tag, catalogue position, claim panel (opens claim popup), 4 related rewards |
| `/servers` | Private server listings, Copy ID, Join (opens claim popup) |
| `/404` (`404.html`) | Friendly not-found page, served with HTTP 404 for unknown URLs and rendered in-app for unknown items/categories |

## Screenshots of the reference vs. the recreation

| Aspect | Reference | Recreation |
|--------|-----------|------------|
| Width | ~480px single column | Fluid, max 1200px container; 2/3/4-col reward grid |
| Navigation | None | Sticky header, desktop nav, mobile drawer, footer link columns |
| Search | Inline filter | URL-synced live search (`?q=`), clear/reset, empty state, a11y status |
| Categories | Pills scroll in one page | Pills + dedicated category routes with pagination |
| Items | Card + dead claim button | Card linking to a real detail page with artwork, metadata, related items; `Claim` opens the staged popup |
| Servers | Join (fake flow) | Copy ID + Join opens the staged claim popup |
| SEO | Title only | Per-route meta, canonical, OG/Twitter, JSON-LD, sitemap, robots |
| Delivery / locker | Third-party CPABuild/AdBlueMedia script + fake verification/delivery + fake live-claim toast (newer reference `stealaneggs.site/STEAL/`: own `api.php` proxy, max 2 offers, fake progress, 120s client-side "unlock", CloudFront lead polling) | Real Roblox public profile lookup + same-origin AdBlueMedia offers (max 4 displayed from real feed), selection and safe links; no fake progress/unlock; completion fail-closed until real `check2.php` lead correlation fields are confirmed |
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
npm test           # Vitest + Testing Library (62 tests)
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
                               PageHero, SectionHeading, ClaimDialog (portal + context, 3-stage flow)
    home/                      Hero, PrivateServersSection
    rewards/                   RewardCard, RewardGrid, CategoryStrip
    servers/                   ServerCard
    item/                      ClaimPanel
    locker/                    AdBlueMediaConfig, AdBlueMediaLocker, AdBlueMediaOfferList, AdBlueMediaOfferCard,
                               AdBlueMediaVerification, ContentLockerIntegration, claimPopupConfig
  data/                        catalog.json (authoritative 23-item dataset), catalog.ts, site.ts
  lib/                         rewards.ts (search/filter/paginate), seo.ts, useSeo.ts, a11y.ts, roblox.ts,
                               adBlueMedia.ts
  pages/                       HomePage, RewardsPage, CategoryPage, ItemPage, ServersPage, NotFoundPage
  styles/                      tokens, base, layout, components, pages
  test/                        setup + catalog/seo + app + locker + server function tests
  scripts/
    build-images.mjs           sharp pipeline (WebP 320/640, icons)
    prerender.mjs              static route rendering, 404, sitemap, robots
    verify-dist.mjs            build acceptance checks
    clean.mjs                  removes dist/ and .ssr/
public/assets/                 Optimized webp images, logos, icons, Outfit font, manifest
reference/assets/originals/    24 unmodified original images downloaded from the reference
netlify/functions/             roblox-profile, adbluemedia-offers, adbluemedia-verify (.mts handlers)
netlify/lib/                   adbluemedia.ts server integration core (feed, signing, verification core)
docs/                          Research, asset inventory, locker guide, testing, deployment
netlify.toml                   Build, functions directory, CSP/security headers, cache policy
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

- [docs/DESIGN_REDESIGN.md](docs/DESIGN_REDESIGN.md) — "Nest & Turf" palette/tokens, compact single-screen locker, researched design skills and adoption, reference-domain removal
- [docs/REFERENCE_RESEARCH.md](docs/REFERENCE_RESEARCH.md) — reference analysis, preserved content, omitted fake flows
- [docs/CPA_LANDING_RESEARCH.md](docs/CPA_LANDING_RESEARCH.md) — newer reference (`stealaneggs.site/STEAL/`) locker study and provider identification
- [docs/ASSET_INVENTORY.md](docs/ASSET_INVENTORY.md) — every image, source URL and rendition
- [docs/CONTENT_LOCKER_INTEGRATION.md](docs/CONTENT_LOCKER_INTEGRATION.md) — Roblox lookup + AdBlueMedia integration architecture, verification fail-closed status, required lead sample, security
- [docs/TESTING.md](docs/TESTING.md) — automated, live API and real-browser QA results (428/428 checks)
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Netlify/GitHub deployment notes and environment
