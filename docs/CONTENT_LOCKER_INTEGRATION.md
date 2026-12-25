# AdBlueMedia Content Locker Integration

The landing page implements the full **CLAIM → Roblox username → real public Roblox profile → VERIFY →
AdBlueMedia Content Locker** flow inside one centered, mobile-first modal. The landing page stays mounted behind
the overlay; nothing redirects away.

The provider is **AdBlueMedia** (formerly CPABuild). The browser never talks to AdBlueMedia directly and never
receives the Offers API key. All provider traffic goes through same-origin Netlify Functions.

## Live provider configuration

| Item | Value / location |
|------|------------------|
| Provider | AdBlueMedia / CPABuild public API |
| Offers Feed | `https://dtvpp42hfuyb2.cloudfront.net/public/offers/feed.php` (server-side only) |
| Lead check | `https://dtvpp42hfuyb2.cloudfront.net/public/external/check2.php` (server-side only) |
| Publisher User ID env | `ADBLUEMEDIA_PUBLISHER_ID` (numeric, Netlify Functions environment) |
| Offers API Key env | `ADBLUEMEDIA_API_KEY` (32-character secret, Netlify Functions environment) |
| Required feed params | `user_id`, `api_key`, optional `ip`, `user_agent`, `s1`, `s2` |
| Lead check params | `user_id`, `api_key`, `testing=0`, `callback=` |
| Polling interval | every 15 seconds after the visitor opens a selected offer |

The numeric Publisher User ID and API key are stored only in the Netlify project environment and are never
committed, logged, returned to the browser or placed in Vite client variables. The browser only knows the
same-origin paths `/api/adbluemedia/offers` and `/api/adbluemedia/verify`; the provider CloudFront host appears
only in `netlify/lib/adbluemedia.ts`.

## Visitor flow

1. Visitor opens the landing page, reward card, item page or `/servers` and clicks CLAIM / Join.
2. The centered popup asks for a Roblox username (validated: 3–20 letters, numbers or underscores only) and
   states that no password, PIN, `.ROBLOSECURITY` cookie or verification code is requested.
3. `POST /api/roblox/profile?username=…` performs the official public Roblox lookup server-side:
   - `POST https://users.roblox.com/v1/usernames/users`
   - `GET https://users.roblox.com/v1/users/{userId}`
   - `GET https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds={userId}&size=150x150&format=Png&isCircular=false`
   Roblox responses have no CORS headers, so the same-origin proxy is required. Successful lookups are cached in
   memory for 5 minutes; duplicate in-flight requests are coalesced. Not-found, invalid, rate-limited and
   unavailable cases return safe error codes and are mapped to friendly inline messages.
4. The review stage shows the real avatar (or built-in fallback if the thumbnail is missing/unsafe), actual
   username, display name, Roblox User ID, Roblox brand row, and the selected reward/server. The visitor can go
   back to change the username.
5. VERIFY opens the locker stage in the same modal. `ContentLockerIntegration` calls
   `POST /api/adbluemedia/offers` with `{ username, robloxUserId, selection: { kind, id } }`.
6. The function generates the opaque visit session id (`s1`), derives `s2` from the reward/server selection,
   calls the authorized AdBlueMedia feed with the server-only credentials, IP and User-Agent, and returns only
   normalized real offers. The UI displays at most four offers from the provider feed (fewer if fewer are
   eligible), using only provider-returned `anchor`, `conversion`, `url` and `network_icon` fields. Each safe
   HTTPS `network_icon` is signed into a same-origin `/api/adbluemedia/icon?t=...` proxy path; missing, unsafe
   or failed images fall back to a clean built-in SVG icon.
7. Selecting an offer highlights it and shows its provider link (`target="_blank"`,
   `rel="noopener noreferrer sponsored"`). Selecting or opening a link never marks completion.
8. When a provider link is opened, the client begins calling `POST /api/adbluemedia/verify` every 15 seconds with
   the signed session and offer tokens.

## Completion verification status (intentionally fail-closed)

**Completion is not enabled yet because a real `check2.php` lead response has not been observed and its field
mapping is not confirmed.** This is deliberate: displaying a fake unlock would be worse than an honest pending
state.

What is known:

- `feed.php` returns a JSON array of up to 10 offers with fields including `id`, `anchor`, `conversion`, `url`,
  `network_icon`, and tracking parameters carried into `url` (`s1`, `s2`).
- Public integrations reference `sub1` as a visitor identifier matched to `user_id`, and all poll
  `check2.php`; some unsafe reference implementations unlock on any non-empty lead, which this project does not
  copy.
- Live probes of `check2.php` for this publisher (with no conversions yet) returned only empty responses:
  `//callback empty visitor`, `[]`, or `cb([])`. No non-empty lead schema, reward field, offer-id field or
  response status field has been verified.
- `LEAD_CORRELATION_PROFILE` in `netlify/lib/adbluemedia.ts` therefore uses `sessionField: 'sub1'` as a
  provisional hint but has `rewardField: null` and `offerFields: []`. While either is unset,
  `POST /api/adbluemedia/verify` returns HTTP 503 `verification_unavailable` without even calling the provider,
  and the UI shows an honest "not enabled yet" message. There is no bypass, no timer-based unlock and no
  client-side completion logic.

What is needed to enable verified completion:

1. Complete one **authorized test lead** through an offer opened from this site (or an equivalent publisher
   dashboard test), and capture the raw `check2.php` redacted JSONP response while that lead is present.
2. Confirm from that sample/provider docs:
   - which lead field carries our `s1` session token (`sub1`?);
   - which field carries our `s2` reward/server token (`sub2`?);
   - which field(s) carry the provider offer id from `feed.php` (`offer.id` / tracking id);
   - whether status/payout fields must also be checked and whether entries can repeat.
3. Put those verified field names in `LEAD_CORRELATION_PROFILE.rewardField` and `offerFields`, add the exact
   sample shape as a unit test and run a real authorized lead through `POST /api/adbluemedia/verify` before
   deployment.

The redacted sample must never include the API key, publisher credentials or unrelated personal data. Do not
send a fake or guessed sample; if the provider response lacks reliable correlation fields, completion must
remain disabled and that limitation reported.

## Components and functions

| File | Role |
|------|------|
| `netlify/functions/roblox-profile.mts` | Same-origin `GET /api/roblox/profile` proxy using only the official Roblox endpoints; in-memory cache + dedupe; safe `*.rbxcdn.com` avatar filtering |
| `netlify/lib/adbluemedia.ts` | Server-side AdBlueMedia core: env validation (`configuration_missing`), feed fetch/normalization including safe `network_icon`, HMAC-signed session/offer/icon tokens, rate limiting, same-origin provider image proxy, `check2.php` parser and fail-closed completion matching |
| `netlify/functions/adbluemedia-offers.mts` | `POST /api/adbluemedia/offers` (Netlify Functions 2.0 handler) |
| `netlify/functions/adbluemedia-verify.mts` | `POST /api/adbluemedia/verify` (15-second client polling target) |
| `netlify/functions/adbluemedia-icon.mts` | `GET /api/adbluemedia/icon?t=...` signed same-origin proxy that streams only validated provider `network_icon` image bytes (timeout, size and content-type limits) |
| `src/lib/roblox.ts` | Client Roblox lookup with small client cache, timeout, abort and typed error mapping |
| `src/lib/adBlueMedia.ts` | Client calls to the two same-origin functions; strict response parsing and typed errors |
| `src/components/locker/AdBlueMediaConfig.ts` | Client-safe config/copy, env-var **names** only, same-origin endpoint paths, max-4 presentation, `safeHttpUrl` |
| `src/components/locker/ContentLockerIntegration.tsx` | Loads real offers, caps display at four, handles loading/error/empty states, selection, safe action links, 15-second verification polling and the real `nextCheckAt` countdown |
| `src/components/locker/LockerIdentityRow.tsx` | Single compact top row: real Roblox avatar/username left, selected reward artwork/name (or server fallback icon) right, plus a reserved-band SVG reward→avatar thread with a moving light pulse; artwork/avatar stay stationary |
| `src/components/locker/AdBlueMediaLocker.tsx` | Locker body: real offer list + inline verification timer line (no separate selected-offer panel) |
| `src/components/locker/AdBlueMediaOfferList.tsx` | Stacked list rendering exactly the offers passed in (no filler cards, no independent scrolling) |
| `src/components/locker/AdBlueMediaOfferCard.tsx` | One compact horizontal offer row (~58–62px) in the unified Egg Omega green theme: provider `network_icon` artwork on the left (36×36, lazy, same-origin proxy) or clean SVG fallback, provider title (`anchor`), provider conversion text (`conversion`), inline Select button, then inline checked indicator + `Open` link once selected, or Completed state |
| `src/components/locker/AdBlueMediaVerification.tsx` | One compact timer line only: genuine clock SVG, honest status (`idle`, `awaiting_completion`, `pending`, `completed`, `failed`) and real next-check countdown |
| `src/components/locker/claimPopupConfig.ts` | Popup copy, Roblox lookup/review copy and error messages, validation |
| `src/components/ui/ClaimDialog.tsx` | Global popup controller: portal, stages, focus trap, scroll lock, Escape/backdrop close, focus restore |

## Security and privacy decisions

- No password, PIN, verification code, `.ROBLOSECURITY` cookie or private Roblox data is requested, stored or
  forwarded. Only public profile fields are shown.
- Publisher ID and Offers API key exist only in Netlify Functions environment variables. Missing/invalid
  configuration returns `configuration_missing` with env-var **names** only and makes no provider call.
- Session/offer tokens are HMAC-signed server-side with the API key, scoped by purpose, and expire after 30
  minutes. A token from another session or reward/server cannot be paired with this session.
- `s1` is an opaque random visit session id; `s2` contains only reward/server selection (for example
  `r_aurora-gragon`), never Roblox username or user ID. Provider URLs are kept server-side in the feed call;
  the browser receives normalized offer data only.
- Offer action URLs are validated as `http(s)` without embedded credentials; unsafe/missing URLs render a
  disabled "Offer link unavailable" state. Provider artwork is never hotlinked: only safe HTTPS provider
  `network_icon` URLs are HMAC-signed into our same-origin icon proxy, which enforces timeout, redirect,
  content-type and byte-size limits and serves with `nosniff`/`same-origin` CORP. Browser CSP stays tight
  (`img-src 'self' data: https://*.rbxcdn.com`).
- Responses use `Cache-Control: no-store`; functions rate-limit by client IP; request bodies are size-limited;
  upstream timeouts are enforced. Provider text is decoded from common HTML entities and rendered as text
  (never HTML).
- No direct provider host appears in the client bundle, and no third-party scripts are loaded. CSP in
  `netlify.toml` stays `default-src 'self'`, `script-src 'self'`, `connect-src 'self'` with only Roblox's image
  CDN allowed for avatars.

## What the UI shows today

- Loading state with spinner and skeleton cards while offers are fetched.
- Up to four real provider offers; honest empty state if none are eligible.
- Honest error states: `configuration_missing` shows "AdBlueMedia locker not configured" (no retry), transient
  errors show "temporarily unavailable" with retry, rate limiting uses the provider retry delay.
- Selecting highlights only that row and swaps its `Select` button for a small check plus inline `Open` link
  to the real provider URL; there is no separate selected-offer summary panel, and neither selecting nor opening
  marks completion.
- Verification timer line sits directly below the offers and stays idle until an offer link is opened; while
  polling it shows `Checking completion` with `Next check in Ns` derived from the real scheduled request (or
  `Checking now…`), and a completion badge appears only if the backend returns `completed` from correlated
  provider data. While lead mapping is unconfirmed, opening an offer leads to the explicit "Verification
  unavailable / completion confirmation is not enabled yet" state.

## Tests

`npm test` covers the Roblox proxy, real offer feed normalization (limit 10 from provider, max 4 displayed),
auth/config/rate-limit errors, signed session/offer verification, cross-session mismatch, expired/tampered
tokens, fail-closed unconfirmed mapping, strict field matching with a confirmed test profile, Roblox lookup
cache/not-found/rate-limit/unsafe-avatar cases, UI loading/empty/error/retry states, real offer cards,
selection, no fake completion, focus/scroll/Escape/backdrop behaviour. See `docs/TESTING.md`.
