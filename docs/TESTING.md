# Testing & Verification

Environment: Android (Termux), Node v24.24.0, npm 12.2.3. Local Chromium/Playwright cannot run on Android,
so real-browser QA runs in GitHub Actions (`ubuntu-latest` + Playwright Chromium) via
`.github/workflows/visual-qa.yml`, against the deployed Netlify URL. PageSpeed Insights was not available
(HTTP 429 quota), so no Lighthouse scores are claimed.

## Automated checks (actual results, 2026-12-25)

| Command | Result |
|---------|--------|
| `npm run typecheck` | Passed — `tsc --noEmit`, 0 errors |
| `npm test` | **4 test files passed, 66/66 tests passed** (Vitest 5.1.2, jsdom 31.3.0, Testing Library) |
| `npm run build` | Passed — client bundle `dist/assets/index-Br3t2bb_.js`, CSS `dist/assets/style-LR_qGMWM.css`; SSR bundle built; **29 routes + 404.html + sitemap.xml (29 URLs) + robots.txt** prerendered |
| `npm run verify:dist` | **1018/1018 checks passed**; JS 339.5 KB, CSS 70.4 KB (uncompressed), dist assets 3.34 MB (includes no-reference-domain checks on every built page and bundle) |

### What the 66 tests cover

`src/test/catalog.test.ts` (16 tests) — dataset/SEO checks: 23 rewards in original order, categories
18/3/2, slugs/artwork metadata, private servers, search/alias matching, pagination, 29 unique titles/canonicals,
noindex for unknown paths, JSON-LD.

`src/test/app.test.tsx` (17 tests)

- Home renders the editorial hero (`Claim AURORA GRAGON` hero button), servers and all 23 reward cards; live search, empty state, clear/reset; category chips; visitor-facing HTML/footer contain no reference-domain link or mention and footer links to `All Rewards`.
- Rewards pagination (12 → 11), in-page search; category pages; not-found routes.
- Item detail page: artwork/headings, informational `AdBlueMedia Content Locker` / `Completion is confirmed only by AdBlueMedia.` note, `Claim <name>` button, related rewards, no dialog or locker region before opening, no third-party scripts.
- **Full claim-popup journey (hero):** CLAIM opens one modal; landing h1 remains mounted; input focus; empty/short/invalid-character errors; valid username → loading lookup stage → mocked `/api/roblox/profile` response → **confirmation stage** with real avatar, username, display name, Roblox User ID, selected reward artwork/name; locker not rendered before VERIFY; **VERIFY** → compact locker stage with accessible `Claim AURORA GRAGON` heading, single `LockerIdentityRow` (real profile left, selected reward artwork/name right), exact sentence `Complete one offer below to unlock your selected reward.`, and no legacy heading/progress/showcase/summary; `ContentLockerIntegration` calls same-origin `/api/adbluemedia/offers` (no API key in the request), renders real fixture offer rows with inline Select → inline Open link (no separate selected-offer panel), selection never marks completion, idle timer shows `Awaiting offer` / `Checks every 15s`, opening starts real polling with `Checking completion` and `Next check in Ns`; `Change username` returns to input with value intact; X closes and restores focus + scroll lock.
- Reward-card entry point: opens with its own item/tag/category, Escape and backdrop close; reopening starts at the username stage with empty input (no stale state flash).
- Item-page entry point; private-server Copy ID + Join journey (confirmation shows server item/ID, locker identity row shows the server fallback icon + exact sentence `Complete one offer below to unlock your selected private server.`); mobile menu and header search focus.

`src/test/locker.test.tsx` (16 tests) — config safety and username/URL validation; real AdBlueMedia flow:
loading skeleton, exactly 4 real fixture offers from 6, real provider titles/`conversion` text, honest empty and
error/retry states, fail-closed `configuration_missing`, no backend call for missing context; compact offer rows
with inline `Select`, selected-row highlight/check and inline safe `Open` link (`noopener`), unsafe URL disabled
state, max 4 offers; provider artwork `<img>` from the signed same-origin proxy with `loading="lazy"`, 36×36
dimensions and clean SVG fallback on missing/errored icons; verification states and real countdown (`Awaiting
offer`, `Checking completion`, `Next check in Ns`, `Completion confirmed`, `Not confirmed / Verification
unavailable`) with no separate selected panel; `LockerIdentityRow` coverage: real avatar/username left, exact
selected reward artwork/name right, stationary artwork, reward-to-avatar SVG thread with `M 300 10 C 232 1, 68
1, 0 10` path, private-server fallback icon with no invented artwork, and no legacy
`RewardShowcase`/`LockerProgress`.

`src/test/server-functions.test.ts` (17 tests) — server-side Netlify handlers with mocked official Roblox
and AdBlueMedia responses:

- AdBlueMedia configuration validation (`configuration_missing` with env-var **names** only, no provider call).
- Offers handler: input validation, rate limiting, `feed.php` call with `user_id` + `api_key` + `s1`/`s2` +
  server-derived IP/UA, up to 10 offers normalized from provider `anchor`/`conversion`/`url`/`network_icon`,
  HTML-entity decoding, plain-text `Auth error` detection, safe URL filtering, `no-store`, and HMAC-signed
  session/offer tokens bound to visitor session, reward/server and selected offer.
- Provider artwork proxy (`/api/adbluemedia/icon?t=...`): signs only safe HTTPS `network_icon` URLs into a
  same-origin URL without leaking provider hosts; serves exact image bytes with image-only content type,
  `nosniff`, `same-origin` CORP and 24h cache; rejects bad/expired tokens, wrong methods, non-image bodies,
  oversized bodies, unsafe URLs and unsafe redirects.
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

**Latest successful run (provider artwork + unified green offers + reward-transfer thread):** [run 51750828264](https://github.com/redonemakhlouf64-cyber/steal-an-egg/actions/runs/51750828264)
on commit `f8e8528`, artifact `visual-qa-site-15` (id `17833604531`), against draft deploy
`6b2e1eef29b33ec2e412d153`; that exact deploy was then published and locked on
`https://steal-an-egg-o9qg.netlify.app` with `lockDeploy`.

`site-journey/results.json`: **444/444 checks passed** — 111 checks each at mobile **360×800**, **390×844**,
**430×932** (all DPR 2) and desktop **1366×900**. The journey uses **real public Roblox accounts** (`Roblox`,
`builderman`) looked up through the live `/api/roblox/profile` proxy and real AdBlueMedia offers through
`/api/adbluemedia/offers` (4 real offers observed on this run: 4/4 provider `network_icon` images loaded through
the same-origin proxy, 36×36, `loading="lazy"`, first child on the left). No offer link is clicked during QA,
so no lead/conversion is created and no third-party offer host is contacted.

Measured compact-locker results from the four viewports:

| Viewport | Popup box (CSS px) | Offer row heights | Internal scroll | Notes |
|----------|--------------------|-------------------|-----------------|-------|
| 360×800 | 340×442.5 at (10, 178.7) | 61.8, 61.8, 61.8, 61.8 | none (`scrollHeight 441 = clientHeight 441`) | 4 real provider icons + green rows, thread 250px from reward to avatar, timer + footer inside |
| 390×844 | 370×431.3 at (10, 206.4) | 58, 58, 61.8, 58 | none (`429 = 429`) | thread 280px spans reward art center to avatar center, landing visible behind |
| 430×932 | 370×431.3 at (30, 250.4) | 58, 58, 61.8, 58 | none (`429 = 429`) | popup ≤85dvh, does not cover full phone screen |
| 1366×900 | 370×431.3 at (498, 234.4) | 58, 58, 61.8, 58 | none (`429 = 429`) | centered desktop popup, same green rows and thread |

All four rows compute identical base styling (Egg Omega green gradient, green border, `#f7fcf8` titles,
`#cfe6d6` descriptions; title contrast 8.17:1, description 6.44:1). The reward-transfer SVG thread sits in
reserved top padding without overlapping avatar/artwork/copy; its `.locker-thread__pulse` runs
`locker-thread-travel` along the path while computed styles confirm reward image, reward wrapper and avatar
image have `animation-name: none` and `transform: none`. Under `prefers-reduced-motion`, the pulse animation is
`none` and hidden. Earlier compact-locker run `51742502326` (428/428) is superseded by this run.

| Area | Checked |
|------|---------|
| Landing | title, hero h1, CLAIM button visible, hero artwork frame visible, hero rail does not overlap the hero paragraph, no horizontal overflow, screenshot |
| CLAIM popup | opens over mounted landing (`main#main-content` + h1 still present), aria-modal, stage `username`, title names selected reward, input focused, scroll locked, screenshot |
| Username validation | empty → `Enter your Roblox username…`, `ab` → min length, `bad name!` → allowed characters; no stage advance; error screenshot |
| Lookup | loading stage with spinner while the real Roblox lookup is in flight, screenshot |
| Confirmation | stage `review`; real avatar URL on `*.rbxcdn.com` loaded (`naturalWidth > 0`), username, display name, Roblox User ID, Roblox branding, selected item + artwork loaded; no locker before VERIFY, screenshot |
| Locker stage | VERIFY → `data-stage="locker"` over the still-visible landing; accessible title `Claim AURORA GRAGON`; no `Unlock Your Reward` heading, progress stepper, `RewardShowcase`, summary chips or selected-offer panel; `LockerIdentityRow` visible at top with real Roblox avatar/username on the left and actual reward artwork/name on the right (side-by-side bounding boxes), stationary artwork, visible glowing reward→avatar SVG thread with moving pulse (disabled under reduced motion); exact sentence `Complete one offer below to unlock your selected reward.`; AdBlueMedia region `data-state="ready"` with **1–4 real provider offers** (provider `anchor` title + `conversion` text, real provider `network_icon` via same-origin signed proxy or clean fallback, 36×36, lazy); all rows share the unified green theme with readable contrast; all offer rows inside popup, compact (≤84px guard; measured 58–61.8px), no internal scrolling (`scrollHeight = clientHeight`), timer line with clock SVG directly below the last offer showing `Awaiting offer` / `Checks every 15s`; selecting highlights the same row, shows a small check and inline real `https` `Open` link (`target=_blank`, `noopener`), keeps all rows/timer/viewport fit, never marks completion and triggers no verification request/fake success; popup width target 340–370px and height ≤85dvh, does not cover the full screen; screenshots at 360/390/430/desktop |
| Network isolation | only our origin + `*.rbxcdn.com` avatar CDN contacted (0 foreign hosts); no third-party scripts; no direct cloudfront/AdBlueMedia/CPABuild/offerclk script; 0 verification requests during QA |
| Close & reopen | X closes, scroll lock released, focus restored to CLAIM trigger; reopen resets to username stage with empty input; Escape from confirmation closes |
| Reward card | `Claim TITAN ZERO` opens with TITAN ZERO; confirmation shows real `builderman` profile (User ID `156`) + `/assets/images/titan-zero-320.webp`; locker identity row keeps `builderman`, the real avatar and the card's `titan-zero-320.webp` artwork, exact unlock sentence, compact layout with no scrolling and real offers; backdrop click closes |
| Item page | `/item/aurora-gragon` loads h1 + artwork + claim button, no horizontal overflow; confirmation shows item + real `Roblox` profile; Escape closes |
| Servers | `/servers` lists servers; Join #1 → confirmation shows server, `Server ID: 2e9a-4f2b`, real `Roblox` profile (User ID `1`); locker identity row keeps `Roblox` left and `Private Server #1` right using the SVG server fallback icon (no fake artwork), exact sentence `Complete one offer below to unlock your selected private server.`, compact one-viewport layout with no scrolling and real offers; `Change username` returns with value preserved; screenshot |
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
10. Oversized multi-section locker (heading, stepper, showcase card, selected-offer panel, large vertical offer cards) pushed the real offers below the mobile fold → replaced with one compact neutral popup, identity row + exact sentence + compact horizontal offer rows + single real-countdown timer line; QA now asserts side-by-side identity, exact copy, row heights, timer placement, no internal scrolling and popup ≤85dvh at 360/390/430/desktop.

### Reference study in CI (`stealaneggs/`)

`scripts/qa/stealaneggs-research.mjs` (mobile 390×844, read-only, placeholder username only, never clicks an
offer) captured how the public reference behaves (2 offers sliced client-side, fake progress, client-side
unlock, `api.php` + CloudFront `check2.php` polling). It is research only; a failure there does not block site
QA. Screenshots/research JSON live under `qa-artifacts/` in the workflow artifact.

## Live verification — https://steal-an-egg-o9qg.netlify.app (2026-12-25, after promotion)

| Check | Result |
|-------|--------|
| Promoted deploy | `6b2e1eef29b33ec2e412d153` from commit `f8e8528` published and locked with `lockDeploy`; home HTML references `style-LR_qGMWM.css` and `index-Br3t2bb_.js` (matching the local verified build), 29 sitemap URLs |
| All 29 routes (`/`, `/rewards`, 3 categories, `/servers`, 23 `/item/:slug`) | **29/29 HTTP 200**, 29 unique titles (prerender verification + spot checks `/`, `/item/aurora-gragon`, `/servers`) |
| Unknown URL (`/definitely-not-a-page`) | **HTTP 404**, `noindex` present |
| Visitor-facing reference domain | absent from home/route HTML and built JS/CSS bundles; `verify:dist` fails the build if the reference domain appears |
| `/api/roblox/profile?username=Roblox` | **200**, real profile `id=1`, avatar on `tr.rbxcdn.com`, `cache-control: public,max-age=60,stale-while-revalidate=240` |
| `/api/roblox/profile?username=zzzz_no_user_8472` | **404** `not_found` |
| `/api/roblox/profile?username=bad%20name!` | **400** `invalid_username` |
| `POST /api/adbluemedia/offers` | **200**, 9 real offers returned by the provider feed on the final check (4 displayed by design, all 4 had `network_icon` signed into same-origin `/api/adbluemedia/icon?t=...` yet no provider host leaked in the response), normalized fields safe, signed session/offer tokens, `no-store` |
| `GET /api/adbluemedia/icon?t=...` | **200** `image/png`, exact provider image bytes with `cache-control: public,max-age=86400,stale-while-revalidate=604800`, `x-content-type-options: nosniff`; invalid token **404** |
| `POST /api/adbluemedia/verify` (valid signed tokens from that offers response) | **503** `verification_unavailable` (intentionally fail-closed; no `check2.php` call because correlation mapping unconfirmed) |
| `POST /api/adbluemedia/verify` (tampered tokens) | **400** `invalid_session` |
| Security headers on `/` | strict CSP (`default-src 'self'`, `script-src 'self'`, `connect-src 'self'`, `img-src 'self' data: https://*.rbxcdn.com`, `frame-ancestors 'none'`), `x-content-type-options: nosniff`, `x-frame-options: DENY`, `referrer-policy`, `permissions-policy`, HSTS |
| Netlify env | `ADBLUEMEDIA_PUBLISHER_ID` set; `ADBLUEMEDIA_API_KEY` set as a secret across production, deploy-preview, branch-deploy contexts (values never printed) |
| Netlify deploy | draft deploy published and **locked** via `lockDeploy` (production `deploy --prod` remains credit-blocked); `published_deploy.locked = true` prevents later CLI drafts from replacing production |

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
