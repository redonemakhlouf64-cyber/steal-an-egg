# Testing & Verification

Environment: Android (Termux), Node v24.24.0, npm 12.2.3. Local Chromium/Playwright cannot run on Android,
so real-browser QA runs in GitHub Actions (`ubuntu-latest` + Playwright Chromium) via
`.github/workflows/visual-qa.yml`, against the deployed Netlify URL. PageSpeed Insights was not available
(HTTP 429 quota), so no Lighthouse scores are claimed.

## Automated checks (actual results, 2026-12-24)

| Command | Result |
|---------|--------|
| `npm run typecheck` | Passed — `tsc --noEmit`, 0 errors |
| `npm test` | **4 test files passed, 59/59 tests passed** (Vitest 5.1.2, jsdom 31.3.0, Testing Library) |
| `npm run build` | Passed — client bundle `dist/assets/index-BhavHeHy.js`, CSS `style-*.css`; SSR bundle built; **29 routes + 404.html + sitemap.xml (29 URLs) + robots.txt** prerendered |
| `npm run verify:dist` | **988/988 checks passed**; JS 335.5 KB, CSS 55.2 KB (uncompressed), dist assets 3.32 MB |

### What the 59 tests cover

`src/test/catalog.test.ts` (16 tests) — dataset/SEO checks: 23 rewards in original order, categories
18/3/2, slugs/artwork metadata, private servers, search/alias matching, pagination, 29 unique titles/canonicals,
noindex for unknown paths, JSON-LD.

`src/test/app.test.tsx` (17 tests)

- Home renders the compact hero (`Claim AURORA GRAGON` hero button), servers and all 23 reward cards; live search, empty state, clear/reset; category chips.
- Rewards pagination (12 → 11), in-page search; category pages; not-found routes.
- Item detail page: artwork/headings, informational `AdBlueMedia Content Locker` / `Completion is confirmed only by AdBlueMedia.` note, `Claim <name>` button, related rewards, no dialog or locker region before opening, no third-party scripts.
- **Full claim-popup journey (hero):** CLAIM opens one modal; landing h1 remains mounted; input focus; empty/short/invalid-character errors; valid username → loading lookup stage → mocked `/api/roblox/profile` response → **confirmation stage** with real avatar, username, display name, Roblox User ID, selected reward artwork/name; locker not rendered before VERIFY; **VERIFY** → locker stage (`Claiming: AURORA GRAGON`, username + selected item retained, landing still visible); `ContentLockerIntegration` calls same-origin `/api/adbluemedia/offers` (no API key in the request), renders real fixture offers, selection never marks completion; `Change username` returns to input with value intact; X closes and restores focus + scroll lock.
- Reward-card entry point: opens with its own item/tag/category, Escape and backdrop close; reopening starts at the username stage with empty input (no stale state flash).
- Item-page entry point; private-server Copy ID + Join journey (server item/ID shown in confirmation, locker stage shows `Joining: Private Server #1`); mobile menu and header search focus.

`src/test/locker.test.tsx` (12 tests) — Roblox lookup loading/error/retry and profile review (avatar,
username, display name, User ID), real AdBlueMedia offer cards (provider `anchor`/`conversion`, selection,
selected-offer panel, safe external link with `noopener`, unsafe URL disabled state, max 4 offers shown),
verification status states with no timers/fake success, and honest `verification_unavailable` fail-closed state.

`src/test/server-functions.test.ts` (14 tests) — server-side Netlify handlers with mocked official Roblox
and AdBlueMedia responses:

- AdBlueMedia configuration validation (`configuration_missing` with env-var **names** only, no provider call).
- Offers handler: input validation, rate limiting, `feed.php` call with `user_id` + `api_key` + `s1`/`s2` +
  server-derived IP/UA, up to 10 offers normalized from provider `anchor`/`conversion`/`url`, HTML-entity
  decoding, plain-text `Auth error` detection, safe http(s) URL filtering, `no-store`, and HMAC-signed
  session/offer tokens bound to visitor session, reward/server and selected offer.
- Verification handler: token signature/expiry/cross-session rejection; **fail-closed** `503
  verification_unavailable` while `LEAD_CORRELATION_PROFILE.rewardField`/`offerFields` are unset (no
  `check2.php` call); strict lead correlation matching when a confirmed test profile is supplied; `callback=`
  kept empty in `check2.php` requests.
- Roblox profile proxy: official endpoints only, 5-minute cache + in-flight dedupe, not-found / invalid /
  rate-limit / unavailable errors, `*.rbxcdn.com` avatar filtering.

## Real-browser QA — GitHub Actions (production)

Workflow: `.github/workflows/visual-qa.yml` (`workflow_dispatch`, inputs `target: site|reference|both`,
`site_url`). Scripts: `scripts/qa/site-journey.mjs`, `scripts/qa/stealaneggs-research.mjs`,
`scripts/qa/reference-research.mjs`, `scripts/qa/visual-qa.mjs`.

**Latest successful production run:** [run 51646985637](https://github.com/redonemakhlouf64-cyber/steal-an-egg/actions/runs/51646985637)
(commit `82b9c69`, production `https://steal-an-egg-o9qg.netlify.app`, artifact `visual-qa-site-7`, id 17792193974).

`site-journey/results.json`: **146/146 checks passed** — 73 mobile (390×844, DPR 2) + 73 desktop (1366×900).
The QA journey
uses **real public Roblox accounts** (`Roblox`, `builderman`) looked up through the live `/api/roblox/profile`
proxy and real AdBlueMedia offers through `/api/adbluemedia/offers`:

| Area | Checked |
|------|---------|
| Landing | title, hero h1, CLAIM button visible, no horizontal overflow, screenshot |
| CLAIM popup | opens over mounted landing (`main#main-content` + h1 still present), aria-modal, stage `username`, title names selected reward, input focused, scroll locked, screenshot |
| Username validation | empty → `Enter your Roblox username…`, `ab` → min length, `bad name!` → allowed characters; no stage advance; error screenshot |
| Lookup | loading stage with spinner while the real Roblox lookup is in flight, screenshot |
| Confirmation | stage `review`; real avatar URL on `*.rbxcdn.com` loaded (`naturalWidth > 0`), username, display name, Roblox User ID, Roblox branding, selected item + artwork loaded; no locker before VERIFY, screenshot |
| Locker stage | VERIFY → `data-stage="locker"`, heading `Claiming: AURORA GRAGON`, username/User ID/item retained, landing still mounted; AdBlueMedia integration region `data-state="ready"` with **1–4 real provider offers** (provider `anchor` title + `conversion` text); selecting an offer highlights it, shows provider title, exposes a safe `https` link opening in a new tab with `noopener`, and never marks completion; opening/selecting triggers no verification poll/fake success; modal fits viewport, no horizontal overflow, screenshots |
| Network isolation | only our origin + `*.rbxcdn.com` avatar CDN contacted; no third-party scripts; no direct cloudfront/AdBlueMedia/CPABuild/offerclk script |
| Close & reopen | X closes, scroll lock released, focus restored to CLAIM trigger; reopen resets to username stage with empty input; Escape from confirmation closes |
| Reward card | `Claim TITAN ZERO` opens with TITAN ZERO; confirmation shows real `builderman` profile (User ID `156`) + `/assets/images/titan-zero-320.webp`; locker keeps item + username and loads real offers; backdrop click closes |
| Item page | `/item/aurora-gragon` loads h1 + artwork + claim button, no horizontal overflow; confirmation shows item + real `Roblox` profile; Escape closes |
| Servers | `/servers` lists servers; Join #1 → confirmation shows server, `Server ID: 2e9a-4f2b`, real `Roblox` profile (User ID `1`); locker shows `Joining: Private Server #1` + real offers; `Change username` returns with value preserved; screenshot |
| Console | no page errors; no site console errors. Netlify’s free-tier injected `/.netlify/scripts/hud` inline bootstrap is blocked by strict CSP and recorded as `injectedHudBlockedByCsp`, not a site error |

**Bugs found and fixed during QA cycles**

1. Reopening the popup briefly showed the previous username/stage because reset ran in an effect after render → `ClaimDialog` is keyed by an open sequence so it remounts clean.
2. QA assertions compared raw `innerText` with mixed case while the UI uppercases with CSS → normalized in QA.
3. Image-loaded check raced with image fetch → waits for `img.decode()`.
4. Pending locker showed a long developer checklist → compact honest visitor message.
5. Netlify HUD CSP noise classified as environment-injected.
6. Offer cards lacked the `data-component="AdBlueMediaOfferCard"` marker expected by QA → added.
7. Real Roblox lookup on shared CI runners can take longer than the original 12 s → client request timeout raised to 25 s and QA review waits to 30 s; several QA steps reuse cached real accounts.

### Reference study in CI (`stealaneggs/`)

`scripts/qa/stealaneggs-research.mjs` (mobile 390×844, read-only, placeholder username only, never clicks an
offer) captured how the public reference behaves (2 offers sliced client-side, fake progress, client-side
unlock, `api.php` + CloudFront `check2.php` polling). It is research only; a failure there does not block site
QA. Screenshots/research JSON live under `qa-artifacts/` in the workflow artifact.

## Live verification — https://steal-an-egg-o9qg.netlify.app (2026-12-24)

| Check | Result |
|-------|--------|
| All 29 routes (`/`, `/rewards`, 3 categories, `/servers`, 23 `/item/:slug`) | **29/29 HTTP 200**, 29 unique titles |
| Unknown URL (`/definitely-not-a-page`) | **HTTP 404**, `noindex` present |
| `/api/roblox/profile?username=Roblox` | **200**, real profile `id=1`, avatar on `tr.rbxcdn.com`, `cache-control: public,max-age=60,stale-while-revalidate=240` |
| `/api/roblox/profile?username=zzzz_no_user_8472` | **404** `not_found` |
| `/api/roblox/profile?username=bad%20name!` | **400** `invalid_username` |
| `POST /api/adbluemedia/offers` | **200**, **8 real offers** returned (provider feed returned 8; client displays max 4), normalized fields safe, `no-store`, no secret/provider host in response |
| `POST /api/adbluemedia/verify` (valid signed tokens) | **503** `verification_unavailable` (intentionally fail-closed; no `check2.php` call because correlation mapping unconfirmed) |
| `POST /api/adbluemedia/verify` (tampered tokens) | **400** `invalid_session` |
| Security headers on `/` | strict CSP (`default-src 'self'`, `script-src 'self'`, `connect-src 'self'`, `img-src 'self' data: https://*.rbxcdn.com`, `frame-ancestors 'none'`), `x-content-type-options: nosniff`, `x-frame-options: DENY`, `referrer-policy`, `permissions-policy` |
| Netlify env | `ADBLUEMEDIA_PUBLISHER_ID` set; `ADBLUEMEDIA_API_KEY` set as a secret across production, deploy-preview, branch-deploy contexts (values never printed) |
| Bundle served | matches local production build after `restoreSiteDeploy` promotion |
| Netlify deploy | draft deploy promoted via `restoreSiteDeploy` (production `deploy --prod` remains credit-blocked) |

## Known limitations / not yet testable live

- **AdBlueMedia completion remains fail-closed and unverified.** Real offers load and render, but the
  `check2.php` response for a non-empty lead has not been observed for this publisher. It is unknown which
  response field carries our `s1` session token (`sub1` is only a hint), our `s2` reward/server selection, or
  the provider offer id. `LEAD_CORRELATION_PROFILE` therefore keeps `rewardField: null` / `offerFields: []`
  and `/api/adbluemedia/verify` returns `503 verification_unavailable` without calling the provider. The UI
  reports completion confirmation is not enabled yet; there is no fake unlock, timer or click-alone success.
  Enabling it requires a real authorized test lead and a raw redacted `check2.php` sample (plus the `s1`/`s2`
  values used for that lead) to confirm the fields before updating the profile and tests.
- Lighthouse/PageSpeed scores not collected (API quota 429).
- Netlify free-tier HUD injection is blocked by CSP (by design) and produces a console error in Chromium; it
  does not affect site behaviour.
- No cross-browser run beyond Chromium (Playwright) and jsdom tests.
