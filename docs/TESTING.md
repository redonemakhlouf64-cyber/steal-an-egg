# Testing & Verification

Environment: Android (Termux), Node **v24.24.0**, npm 12.2.3. No local Chromium/Playwright is available on
this device, so browser rendering was checked through Cloudflare Browser Rendering screenshots and live HTTP
requests against the deployed site. PageSpeed Insights API was attempted but returned HTTP 429 (shared
anonymous daily quota exceeded), so **no Lighthouse scores are claimed**.

## Automated checks (actual results)

| Command | Result |
|---------|--------|
| `npm run typecheck` | Passed — `tsc --noEmit`, 0 errors |
| `npm test` | **2 test files passed, 30/30 tests passed** (Vitest 5.1.2, jsdom 31.3.0, Testing Library) |
| `npm run build` | Passed — 63 client modules; `dist/index.html` 1.24 kB, CSS 33.6 kB, JS ~312 kB; SSR bundle built; **29 routes + 404.html + sitemap.xml (29 URLs) + robots.txt** prerendered |
| `npm run verify:dist` | **744/744 checks passed**; bundle sizes JS 304.8 kB, CSS 33.5 kB, dist assets 3.27 MB |

### What the 30 tests cover

`src/test/catalog.test.ts` (16 tests)
- 23 rewards, 1–23 original order, category split 18 pets / 3 trails / 2 eggs
- unique slugs, artwork metadata and source URLs; all 320w/640w WebP files, cover, icon and font exist
- private server IDs, same-category related items
- search normalization, alias matching (`Aurora Dragon` → `AURORA GRAGON`), tag/category queries, no-result
- pagination (12/page, 2 pages, clamping, empty list), safe `?page=` parsing, compact page list
- 29 unique titles + self-canonicals, noindex for unknown paths, escaped head tags and valid JSON-LD

`src/test/app.test.tsx` (14 tests)
- home renders hero, both servers and all 23 rewards; live search + empty state + reset
- category chips and reset; rewards page pagination (12 → 11) and in-page search
- category page items; not-found for unknown category, unknown item and unknown route
- item page title/metadata, reserved `ContentLockerPlaceholder`, related rewards, canonical + `document.title`
- **isolation assertions:** no cloudfront/adbluemedia/locker script, no Roblox-verification UI, no textbox or
  "VERIFY & CLAIM ITEM" flow on item pages
- servers page: Copy ID writes to clipboard; Join opens dialog with placeholder; Escape closes
- mobile menu open/close; header search button focuses catalog search
- placeholder props: `hidden`, `showMessage={false}`, `width`, `height`, `position="sticky"|"overlay"`

`scripts/verify-dist.mjs` (744 checks) additionally asserts for every built page:
route file exists, title/description/canonical/OG/Twitter/JSON-LD present, single `h1`, markers replaced,
placeholder present on item pages only, no forbidden third-party hosts/tokens, allowed external URLs only,
sitemap length, robots, manifest, all 53 public assets, JS/CSS emitted.

## Live verification — https://steal-an-egg-o9qg.netlify.app

Checked after promoting the production deploy on 2026-12-24:

| Check | Result |
|-------|--------|
| All 29 routes (`/`, `/rewards`, 3 categories, `/servers`, 23 `/item/:slug`) | **29/29 HTTP 200**, 29 unique titles, canonical matches requested URL, indexable (no `noindex`) |
| Public assets (robots, sitemap, manifest, icons, font, 46 reward WebPs, cover) | **53/53 HTTP 200** |
| Unknown URL (`/definitely-not-a-page`) | **HTTP 404**, `noindex` present in `404.html` |
| `/rewards/` trailing slash | **301 → `/rewards`** (matches canonical) |
| `sitemap.xml` | 29 URLs on the production origin |
| Security headers on `/` | `content-security-policy`, `x-content-type-options`, `x-frame-options`, `referrer-policy`, `permissions-policy`, COOP/CORP, HSTS present |
| `cache-control` on HTML | `public,max-age=0,must-revalidate` |
| `x-robots-tag` on production | absent (drafts had `noindex`) |

## Visual QA (Cloudflare Browser Rendering screenshots)

Reviewed at desktop 1280px (hero, full home, rewards, item) and mobile 390×844 (home, rewards):

- Hero, trust badges, drop banner, CTAs, stats and the 4-column reward grid render as designed.
- **Issue found and fixed:** the mobile menu button was visible on desktop because `components.css` was loaded
  after `layout.css` (equal specificity). Fixed with a more specific selector; re-checked on the next deploy.
- **Issue found and fixed:** `/rewards` initially 301-redirected to `/rewards/` because routes were emitted as
  `rewards/index.html`. Routes are now emitted as `rewards.html` (Pretty URLs), so canonical URLs return 200.
- **Issue found and fixed:** `ContentLockerPlaceholder` lost its default title/message when props were omitted
  (explicit `undefined` overwrote defaults). Caught by tests; now uses per-prop defaults.
- Artwork appears dark in some screenshots because the source PNGs have dark-blue tones and transparent
  backgrounds, and screenshots were captured during the 0.35 s image fade-in. No asset was replaced.

## Known limitations

- No automated cross-browser E2E (no Chromium locally). Interaction coverage is via jsdom/Testing Library; real
  browser rendering was only sampled with screenshots.
- Lighthouse/PageSpeed scores not collected (API quota 429).
- Clipboard copy falls back to an inline "Copy failed" message if the browser denies clipboard access.
- The "Copy ID" and dialog interactions were not exercised in a real browser via automation; they are covered
  by unit tests with a mocked clipboard.
