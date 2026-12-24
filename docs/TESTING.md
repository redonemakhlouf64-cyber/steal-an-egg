# Testing & Verification

Environment: Android (Termux), Node v24.24.0, npm 12.2.3. Local Chromium/Playwright cannot run on Android,
so real-browser QA runs in GitHub Actions (`ubuntu-latest` + Playwright Chromium 1.66) via
`.github/workflows/visual-qa.yml`, against the deployed Netlify production URL. PageSpeed Insights was not
available (HTTP 429 quota), so no Lighthouse scores are claimed.

## Automated checks (actual results, 2026-12-24)

| Command | Result |
|---------|--------|
| `npm run typecheck` | Passed — `tsc --noEmit`, 0 errors (Node types added for the catalog test) |
| `npm test` | **2 test files passed, 40/40 tests passed** (Vitest 5.1.2, jsdom 31.3.0, Testing Library) |
| `npm run build` | Passed — client bundle `dist/assets/index-CR6akvSe.js`, CSS `style-*.css`; SSR bundle built; **29 routes + 404.html + sitemap.xml (29 URLs) + robots.txt** prerendered |
| `npm run verify:dist` | **895/895 checks passed**; JS 320.1 KB, CSS 47.7 KB (uncompressed), dist assets 3.30 MB |

### What the 40 tests cover

`src/test/catalog.test.ts` (16 tests) — unchanged dataset/SEO checks: 23 rewards in original order, categories
18/3/2, slugs/artwork metadata, private servers, search/alias matching, pagination, 29 unique titles/canonicals,
noindex for unknown paths, JSON-LD.

`src/test/app.test.tsx` (24 tests)

- Home renders the compact hero (`Claim AURORA GRAGON` hero button), servers and all 23 reward cards; live search, empty state, clear/reset; category chips.
- Rewards pagination (12 → 11), in-page search; category pages; not-found routes.
- Item detail page: artwork/headings, informational `Verification not configured` chip, `Claim <name>` button, related rewards, no dialog or locker region before opening, no third-party scripts.
- **Full claim-popup journey (hero):** CLAIM opens one modal; landing h1 remains mounted; input focus; empty/short/invalid-character errors; valid username → **confirmation stage** with selected item artwork (own `/assets/images/aurora-gragon-320.webp`), item name and username; locker not rendered before VERIFY; **VERIFY** → locker stage (`Claiming: AURORA GRAGON`, username + selected item retained, landing still visible); `ContentLockerIntegration` region `data-state="documentation_required"` with honest `Verification not configured` / `AdnMedia not connected` copy; no script/iframe/form/button/link inside; no fake success copy; zero `fetch` calls; `Change username` returns to input with value intact; X closes and restores focus + scroll lock.
- Reward-card entry point: opens with its own item/tag/category, Escape and backdrop close; reopening starts at the username stage with empty input (no stale state flash).
- Item-page entry point; private-server Copy ID + Join journey (server item/ID shown in confirmation, locker stage shows `Joining: Private Server #1`); mobile menu and header search focus.
- **`ContentLockerIntegration` / AdnMedia isolate & ready-state rendering:**
  - default fail-closed state, no scripts/forms/buttons/links/images, no network calls;
  - `hidden`, `width`, `height`, `position` props;
  - default config ships with no docs URL, integration method, script/API URL or identifier values; identifiers are referenced only by env-var names with `role: null`, `clientSafe: null`; `getAdnMediaIntegrationState()` → `documentation_required` / `configuration_missing` / `ready` paths;
  - injected ready-config test: **exactly four offers render together** when four are supplied (provider icons loaded, no filler), **only two when two are supplied**, selection highlights the card and adds the **selected-offer panel at the top** with next step, official action link is `target="_blank"` + `rel="noopener noreferrer sponsored"`, other offers stay selectable;
  - unsafe (`javascript:`, `data:`) or missing action URLs render disabled `Offer link unavailable` instead of a link;
  - `AdnMediaVerification` displays only the state supplied (`idle`, `awaiting_completion`, `pending`, `failed`, `completed`) with no timers or automatic success;
  - username validation unit checks.

`scripts/verify-dist.mjs` (895 checks) — every route file/title/description/canonical/OG/Twitter/JSON-LD,
single h1, markers replaced, no legacy `ContentLockerPlaceholder`, closed popup leaves no statically rendered
locker, deceptive reference copy absent from HTML and bundles, `ContentLockerIntegration` present in bundle,
no forbidden third-party hosts/tokens, allowed external URLs only, sitemap/robots/manifest, all public assets.

## Real-browser QA — GitHub Actions (production)

Workflow: `.github/workflows/visual-qa.yml` (`workflow_dispatch`, inputs `target: site|reference|both`,
`site_url`). Scripts: `scripts/qa/site-journey.mjs`, `scripts/qa/stealaneggs-research.mjs`,
`scripts/qa/reference-research.mjs`, `scripts/qa/visual-qa.mjs`.

**Final successful run:** [run 51630866374](https://github.com/redonemakhlouf64-cyber/steal-an-egg/actions/runs/51630866374)
(commit `b665df9`, production `https://steal-an-egg-o9qg.netlify.app`, artifact `visual-qa-both-4`, id 17785618151).

`site-journey/results.json`: **114/114 checks passed** — 57 mobile (390×844, DPR 2) + 57 desktop (1366×900).

Covered on both viewports against the live site:

| Area | Checked |
|------|---------|
| Landing | title, hero h1, CLAIM button visible, no horizontal overflow, screenshot |
| CLAIM popup | opens over mounted landing (`main#main-content` + h1 still present), aria-modal, stage `username`, title names selected reward, input focused, scroll locked, screenshot |
| Username validation | empty → `Enter your Roblox username…`, `ab` → min length, `bad name!` → allowed characters; no stage advance; error screenshot |
| Confirmation | stage `review`, shows item name + `Selected item`, username + `Roblox username`, reward artwork `/assets/images/aurora-gragon-320.webp` loaded (`naturalWidth > 0`), no locker before VERIFY, screenshot |
| Locker stage | VERIFY → `data-stage="locker"`, heading `Claiming: AURORA GRAGON`, username retained, selected item summary retained, AdnMedia region + `AdnMediaLocker` mounted, landing still mounted, fail-closed copy + no fabricated offers/links/buttons/scripts in pending locker, no fake success text, modal fits viewport, no horizontal overflow, dialog height bounded, full-viewport + dialog-only screenshots |
| Network isolation | only host contacted = `steal-an-egg-o9qg.netlify.app`; no third-party scripts; no cloudfront/adbluemedia/CPABuild/offerclk script |
| Close & reopen | X closes, scroll lock released, focus restored to CLAIM trigger; reopen resets to username stage with empty input; Escape from confirmation closes |
| Reward card | `Claim TITAN ZERO` opens with TITAN ZERO; confirmation inherits item + `/assets/images/titan-zero-320.webp`; locker keeps item + username; backdrop click closes |
| Item page | `/item/aurora-gragon` loads h1 + artwork + claim button, no horizontal overflow, confirmation shows item + username, Escape closes |
| Servers | `/servers` lists servers; Join #1 → confirmation shows server, `Server ID: 2e9a-4f2b`, username; locker shows `Joining: Private Server #1` + AdnMedia region; `Change username` returns with value preserved; screenshot |
| Console | no page errors; no site console errors. Netlify’s free-tier injected `/.netlify/scripts/hud` inline bootstrap is blocked by our strict CSP 3× per viewport (recorded as `injectedHudBlockedByCsp`, not a site error) |

**Bugs found and fixed during this QA cycle**

1. Reopening the popup briefly showed the previous username/stage because the reset ran in an effect after render → `ClaimDialog` is now keyed by an open sequence so it remounts clean; confirmed by the “reopen starts empty” check.
2. QA assertions compared raw `innerText` with mixed case while the UI uppercases with CSS → assertions normalized; UI unchanged.
3. Image-loaded check raced with image fetch → waits for `img.decode()`.
4. Pending locker showed a long developer checklist to visitors → replaced with a compact honest visitor message; styles cleaned.
5. Netlify HUD CSP noise correctly classified as environment-injected.

Earlier failing run (51628987180, commit `c0063e1`) exposed items 1–3 and was superseded.

### Reference study in CI (`stealaneggs/`)

`scripts/qa/stealaneggs-research.mjs` (mobile 390×844, read-only, only placeholder username `QA_Visitor_01`,
never clicks an offer): **ok=true** in run 51630866374. Observed:

- title “Steal an Egg all drops”; 47 `.roblox-claim-btn` elements; timer `4:59` present.
- Popup: “Claim your Brockodile Treadmill”, input placeholder “Your Roblox username”, item preview, button “CLAIM NOW”.
- Empty username → “Please enter your Roblox username.”.
- Progress screen “Locating account / Generating item / Encrypting transfer / Ready to deliver” — fake.
- Offers screen: **2 offer cards shown** (script slices to 2), “Verify” action, new-tab links on host `jump.offerclk.net`, icons on `mybenefitstatus.info`; status “Waiting for task completion…”; expiry note “This offer expires in 4:56”.
- Endpoint hit during flow: `GET stealaneggs.site/STEAL/api.php` (JSON keys `url`, `anchor`, `conversion`, `network_icon`, `isCustom`; 2 offers; all `jump.offerclk.net`).
- Page hosts contacted: `stealaneggs.site`, `www.googletagmanager.com`, `fonts.googleapis.com`, `fonts.gstatic.com`, `www.google-analytics.com`, `abadaoucht.com`, `mybenefitstatus.info` (avatar lookup to `abadaoucht.com` had fired in an earlier manual pass; it is not needed for the unlock).
- Source confirms polling `dtvpp42hfuyb2.cloudfront.net/public/external/check2.php` every 15 s and a 120 s client-side fake unlock for `isCustom` offers. No AdnMedia endpoint/script was present.
- Screenshots: `stealaneggs/01-landing.png`, `02-username-popup.png`, `03-progress-screen.png`, `04-offers-screen.png`; raw observations in `stealaneggs/research.json`.

Older reference (`reference/`) captures remain in the same artifact for comparison.

## Live verification — https://steal-an-egg-o9qg.netlify.app (after final promote, 2026-12-24)

| Check | Result |
|-------|--------|
| All 29 routes (`/`, `/rewards`, 3 categories, `/servers`, 23 `/item/:slug`) | **29/29 HTTP 200**, 29 unique titles, no `x-robots-tag` noindex |
| Public assets (robots, sitemap, manifest, 3 icons, font, 46 reward WebPs, 2 logos) | **57/57 HTTP 200** |
| Unknown URL (`/definitely-not-a-page`) | **HTTP 404**, `noindex` present |
| `/rewards/` trailing slash | **301 → `/rewards`** |
| `sitemap.xml` | 29 URLs on production origin |
| Bundle served | `assets/index-CR6akvSe.js` (matches the locally built bundle) |
| Security headers on `/` | strict CSP (`default-src 'self'`, `script-src 'self'`, `connect-src 'self'`, `frame-ancestors 'none'`), `x-content-type-options`, `x-frame-options: DENY`, `referrer-policy`, `permissions-policy`, COOP/CORP |
| Netlify deploy | draft `6b2d50af6d07f70a6b0ced10` promoted via `restoreSiteDeploy` |

## Known limitations / not yet testable live

- **AdnMedia live offers/completion cannot be tested**: no official AdnMedia docs, script/API URL, field
  mapping or callback verification scheme exists in hand, and the supplied identifiers are kept out of the
  repo and unused. The 4-offer grid, selection, selected-offer panel, safe action links and verification
  status states are covered by unit tests with injected props/config only. Once official details are
  provided, browser QA’s `data-state="ready"` branch will assert real rendered offers, and completion must be
  verified through the official server-side mechanism.
- Lighthouse/PageSpeed scores not collected (API quota 429).
- Netlify free-tier HUD injection is blocked by CSP (by design) and produces a console error in Chromium; it
  does not affect site behaviour.
- No cross-browser run beyond Chromium (Playwright) and jsdom tests.
