# Testing & Verification

Environment: Android (Termux), Node v24.24.0, npm 12.2.3. Local Chromium/Playwright cannot run on Android,
so real-browser QA runs in GitHub Actions (`ubuntu-latest` + Playwright Chromium) via
`.github/workflows/visual-qa.yml`, against the deployed Netlify URL. PageSpeed Insights was not available
(HTTP 429 quota), so no Lighthouse scores are claimed.

## Automated checks (actual results, 2026-12-24)

| Command | Result |
|---------|--------|
| `npm run typecheck` | Passed — `tsc --noEmit`, 0 errors |
| `npm test` | **4 test files passed, 62/62 tests passed** (Vitest 5.1.2, jsdom 31.3.0, Testing Library) |
| `npm run build` | Passed — client bundle `dist/assets/index-C7_dmVM3.js`, CSS `dist/assets/style-BvJYE99I.css`; SSR bundle built; **29 routes + 404.html + sitemap.xml (29 URLs) + robots.txt** prerendered |
| `npm run verify:dist` | **1018/1018 checks passed**; JS 343.2 KB, CSS 77.5 KB (uncompressed), dist assets 3.35 MB (includes no-reference-domain checks on every built page and bundle) |

### What the 62 tests cover

`src/test/catalog.test.ts` (16 tests) — dataset/SEO checks: 23 rewards in original order, categories
18/3/2, slugs/artwork metadata, private servers, search/alias matching, pagination, 29 unique titles/canonicals,
noindex for unknown paths, JSON-LD.

`src/test/app.test.tsx` (17 tests)

- Home renders the editorial hero (`Claim AURORA GRAGON` hero button), servers and all 23 reward cards; live search, empty state, clear/reset; category chips; visitor-facing HTML/footer contain no reference-domain link or mention and footer links to `All Rewards`.
- Rewards pagination (12 → 11), in-page search; category pages; not-found routes.
- Item detail page: artwork/headings, informational `AdBlueMedia Content Locker` / `Completion is confirmed only by AdBlueMedia.` note, `Claim <name>` button, related rewards, no dialog or locker region before opening, no third-party scripts.
- **Full claim-popup journey (hero):** CLAIM opens one modal; landing h1 remains mounted; input focus; empty/short/invalid-character errors; valid username → loading lookup stage → mocked `/api/roblox/profile` response → **confirmation stage** with real avatar, username, display name, Roblox User ID, selected reward artwork/name; locker not rendered before VERIFY; **VERIFY** → locker stage (`Unlock Your Reward`, selected claim eyebrow, username + User ID + selected item retained, landing still visible); `ContentLockerIntegration` calls same-origin `/api/adbluemedia/offers` (no API key in the request), renders real fixture offers and selected-offer summary, selection never marks completion; `Change username` returns to input with value intact; X closes and restores focus + scroll lock.
- Reward-card entry point: opens with its own item/tag/category, Escape and backdrop close; reopening starts at the username stage with empty input (no stale state flash).
- Item-page entry point; private-server Copy ID + Join journey (server item/ID shown in confirmation, locker stage shows `Joining Private Server #1` with the private-server showcase); mobile menu and header search focus.

`src/test/locker.test.tsx` (15 tests) — Roblox lookup loading/error/retry and profile review (avatar,
username, display name, User ID), real AdBlueMedia offer cards (provider `anchor`/`conversion`, selection,
selected-offer panel, safe external link with `noopener`, unsafe URL disabled state, max 4 offers shown),
verification status states with no timers/fake success, honest `verification_unavailable` fail-closed state,
and `RewardShowcase` coverage: exact selected reward artwork/name/tag/category and waiting copy (`PUMPKIN GOLEM`),
a different reward (`TITAN ZERO`) plus private-server fallback (`Your private server is waiting!`, no invented
artwork), rarity-tier derivation from the existing tag only, particles/animation hooks, and no delivery claim.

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

## Real-browser QA — GitHub Actions

Workflow: `.github/workflows/visual-qa.yml` (`workflow_dispatch`, inputs `target: site|reference|both`,
`site_url`). Scripts: `scripts/qa/site-journey.mjs`, `scripts/qa/stealaneggs-research.mjs`,
`scripts/qa/reference-research.mjs`, `scripts/qa/visual-qa.mjs`.

**Latest successful run (redesign, final):** [run 51672401832](https://github.com/redonemakhlouf64-cyber/steal-an-egg/actions/runs/51672401832)
on commit `bf8f266`, artifact `visual-qa-site-11` (id `17803451250`), against draft deploy
`6b2d92331487caf24e3b1d40`; that exact deploy was then promoted to
`https://steal-an-egg-o9qg.netlify.app` via `restoreSiteDeploy`.

`site-journey/results.json`: **180/180 checks passed** — 90 mobile (390×844, DPR 2) + 90 desktop (1366×900).
The journey uses **real public Roblox accounts** (`Roblox`, `builderman`) looked up through the live
`/api/roblox/profile` proxy and real AdBlueMedia offers through `/api/adbluemedia/offers`. No offer link is
clicked during QA, so no lead/conversion is created and no third-party offer host is contacted.

An earlier redesigned run ([51669723665](https://github.com/redonemakhlouf64-cyber/steal-an-egg/actions/runs/51669723665),
commit `22a750f`, artifact `visual-qa-site-10`) passed its original 174/174 checks but visual inspection of the
screenshots found two desktop-only layout defects that automated assertions had not covered: a vertical hero
rail inherited from the old stylesheet overlapping the hero paragraph, and locker summary chips overflowing the
right edge of the modal. Commit `bf8f266` fixes both (resets the rail to a horizontal top strip and stacks the
locker heading/summary) and adds QA guards for them; run `51672401832` is the verified re-run.

| Area | Checked |
|------|---------|
| Landing | title, hero h1, CLAIM button visible, hero artwork frame visible, hero rail does not overlap the hero paragraph, no horizontal overflow, screenshot |
| CLAIM popup | opens over mounted landing (`main#main-content` + h1 still present), aria-modal, stage `username`, title names selected reward, input focused, scroll locked, screenshot |
| Username validation | empty → `Enter your Roblox username…`, `ab` → min length, `bad name!` → allowed characters; no stage advance; error screenshot |
| Lookup | loading stage with spinner while the real Roblox lookup is in flight, screenshot |
| Confirmation | stage `review`; real avatar URL on `*.rbxcdn.com` loaded (`naturalWidth > 0`), username, display name, Roblox User ID, Roblox branding, selected item + artwork loaded; no locker before VERIFY, screenshot |
| Locker stage | VERIFY → `data-stage="locker"`, heading `Unlock Your Reward`, selected-claim eyebrow (`Claiming AURORA GRAGON` or `Joining PRIVATE SERVER #1`), Account/Reward/Unlock indicator, username/User ID/item summary **staying inside the modal**, landing still mounted; `RewardShowcase` shows actual selected artwork/name/tag, waiting copy, animation layers and tier `uncommon` for `NEW DROP`; AdBlueMedia region `data-state="ready"` with **1–4 real provider offers** (provider `anchor` title + `conversion` text); selecting an offer highlights it, shows the selected-offer panel with provider title, exposes a safe `https` link opening in a new tab with `noopener`, and never marks completion; opening/selecting triggers no verification poll/fake success; modal fits viewport, no horizontal overflow, screenshots |
| Network isolation | only our origin + `*.rbxcdn.com` avatar CDN contacted (0 foreign hosts); no third-party scripts; no direct cloudfront/AdBlueMedia/CPABuild/offerclk script; 0 verification requests during QA |
| Close & reopen | X closes, scroll lock released, focus restored to CLAIM trigger; reopen resets to username stage with empty input; Escape from confirmation closes |
| Reward card | `Claim TITAN ZERO` opens with TITAN ZERO; confirmation shows real `builderman` profile (User ID `156`) + `/assets/images/titan-zero-320.webp`; locker showcase uses the card reward artwork and derived tier `epic`; locker keeps item + username and loads real offers; backdrop click closes |
| Item page | `/item/aurora-gragon` loads h1 + artwork + claim button, no horizontal overflow; confirmation shows item + real `Roblox` profile; Escape closes |
| Servers | `/servers` lists servers; Join #1 → confirmation shows server, `Server ID: 2e9a-4f2b`, real `Roblox` profile (User ID `1`); locker shows private-server showcase (`Your private server is waiting!`, tier `server`), summary chips inside the modal and real offers; `Change username` returns with value preserved; screenshot |
| Console | no page errors; no site console errors. Netlify free-tier HUD injection is blocked by strict CSP and tracked separately (`injectedHudBlockedByCsp`, 0 on this run), not as a site error |

**Bugs found and fixed during QA cycles**

1. Reopening the popup briefly showed the previous username/stage because reset ran in an effect after render → `ClaimDialog` is keyed by an open sequence so it remounts clean.
2. QA assertions compared raw `innerText` with mixed case while the UI uppercases with CSS → normalized in QA.
3. Image-loaded check raced with image fetch → waits for `img.decode()`.
4. Pending locker showed a long developer checklist → compact honest visitor message.
5. Netlify HUD CSP noise classified as environment-injected.
6. Offer cards lacked the `data-component="AdBlueMediaOfferCard"` marker expected by QA → added.
7. Real Roblox lookup on shared CI runners can take longer than the original 12 s → client request timeout raised to 25 s and QA review waits to 30 s; several QA steps reuse cached real accounts.
8. Old desktop-only `.hero__rail` absolute/vertical rules leaked through the redesign → reset the rail to a horizontal top strip in `redesign.css`; added a bounding-box overlap guard to QA.
9. Desktop locker heading used a two-column grid and the summary chips overflowed the modal → stacked heading/summary with centered wrapping chips; added a "summary chips stay inside the modal" guard for both reward and private-server stages.

### Reference study in CI (`stealaneggs/`)

`scripts/qa/stealaneggs-research.mjs` (mobile 390×844, read-only, placeholder username only, never clicks an
offer) captured how the public reference behaves (2 offers sliced client-side, fake progress, client-side
unlock, `api.php` + CloudFront `check2.php` polling). It is research only; a failure there does not block site
QA. Screenshots/research JSON live under `qa-artifacts/` in the workflow artifact.

## Live verification — https://steal-an-egg-o9qg.netlify.app (2026-12-24, after promotion)

| Check | Result |
|-------|--------|
| Promoted deploy | `6b2d92331487caf24e3b1d40` from commit `bf8f266` promoted via `restoreSiteDeploy` at 21:49 UTC; home HTML references `style-BvJYE99I.css` and `index-C7_dmVM3.js` (matching the local verified build) |
| All 29 routes (`/`, `/rewards`, 3 categories, `/servers`, 23 `/item/:slug`) | **29/29 HTTP 200**, 29 unique titles (prerender verification + spot checks `/`, `/item/aurora-gragon`, `/servers`) |
| Unknown URL (`/definitely-not-a-page`) | **HTTP 404**, `noindex` present |
| Visitor-facing reference domain | absent from home/route HTML and built JS/CSS bundles; `verify:dist` fails the build if the reference domain appears |
| `/api/roblox/profile?username=Roblox` | **200**, real profile `id=1`, avatar on `tr.rbxcdn.com`, `cache-control: public,max-age=60,stale-while-revalidate=240` |
| `/api/roblox/profile?username=zzzz_no_user_8472` | **404** `not_found` |
| `/api/roblox/profile?username=bad%20name!` | **400** `invalid_username` |
| `POST /api/adbluemedia/offers` | **200**, real offers returned by the provider feed (2 on the final check; varies by visit, client displays max 4), normalized fields safe, signed session/offer tokens, `no-store`, no secret/provider host in response |
| `POST /api/adbluemedia/verify` (valid signed tokens) | **503** `verification_unavailable` (intentionally fail-closed; no `check2.php` call because correlation mapping unconfirmed) |
| `POST /api/adbluemedia/verify` (tampered tokens) | **400** `invalid_session` |
| Security headers on `/` | strict CSP (`default-src 'self'`, `script-src 'self'`, `connect-src 'self'`, `img-src 'self' data: https://*.rbxcdn.com`, `frame-ancestors 'none'`), `x-content-type-options: nosniff`, `x-frame-options: DENY`, `referrer-policy`, `permissions-policy`, HSTS |
| Netlify env | `ADBLUEMEDIA_PUBLISHER_ID` set; `ADBLUEMEDIA_API_KEY` set as a secret across production, deploy-preview, branch-deploy contexts (values never printed) |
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
