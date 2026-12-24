# AdnMedia Content Locker Integration (fail-closed)

The landing page has the complete **CLAIM → username → confirmation → VERIFY → AdnMedia Content Locker**
experience implemented, with a single isolated provider boundary. The locker ships **fail-closed** because no
official AdnMedia content-locker documentation could be verified and the two privately supplied identifiers
could not be classified safely. No offers, tracking links, callbacks or credentials are invented or committed.

## Visitor flow (implemented)

1. Landing page (hero, reward cards, item pages, private servers).
2. Visitor clicks **CLAIM** (`Claim AURORA GRAGON` on the hero, `Claim <name>` on cards/item pages, `Join` on servers).
3. Centered popup asks for a Roblox **username** with inline validation (required, 3–20 characters, letters/numbers/underscores only) and a privacy note.
4. Next stage shows the **selected item** (own artwork + name) and the **username**, and asks for confirmation.
5. Visitor clicks **VERIFY**. The **AdnMedia Content Locker** stage opens in the same centered modal overlay above the landing page. The landing page stays mounted and visible behind the overlay; nothing redirects.
6. The locker renders through `ContentLockerIntegration → AdnMediaLocker → AdnMediaOfferList → AdnMediaOfferCard → AdnMediaVerification`.
   - With the default config it shows an honest **“Verification not configured / AdnMedia not connected”** panel and makes **zero network requests** and loads **zero third-party scripts**.
   - When an authorized adapter supplies real data, it renders only the eligible offers actually returned (up to four shown together; fewer if fewer are eligible), a selected-offer panel at the top, and verification state taken only from the provider response/callback.

Copy never claims delivery, unlocking, or verification before the provider confirms it. No password, PIN or
verification code is collected.

## Components

| File | Role |
|------|------|
| `src/components/locker/AdnMediaConfig.ts` | Single source of truth: provider state, identifier references (env-var **names** only), layout, copy, `safeHttpUrl`, `getAdnMediaIntegrationState` |
| `src/components/locker/AdnMediaLocker.tsx` | Locker body: fail-closed pending panel, or selected-offer panel + offer list + verification status when `state === 'ready'` |
| `src/components/locker/AdnMediaOfferList.tsx` | Scrollable grid rendering exactly the offers passed in (no filler cards) |
| `src/components/locker/AdnMediaOfferCard.tsx` | One provider offer: image/icon, title, description, requirements, estimate, selection or safe official action link |
| `src/components/locker/AdnMediaVerification.tsx` | Pure presentational status: `idle`, `awaiting_completion`, `pending`, `completed`, `failed` |
| `src/components/locker/ContentLockerIntegration.tsx` | Isolated integration boundary used by the claim popup |
| `src/components/locker/claimPopupConfig.ts` | Popup copy, stage labels and username validation |
| `src/components/ui/ClaimDialog.tsx` | Single global popup controller (portal, focus trap, scroll lock, Escape/backdrop close, focus restore) |
| `src/styles/pages.css`, `src/styles/components.css` | Mobile-first modal, confirmation, locker, offer-card and verification styles |

`AdnMediaLocker` accepts only data handed to it via props (`offers`, `verification`, callbacks). It contains no
timers, no simulated progress and no automatic success. A `completed` state is displayed only if the supplied
verification state is `completed` from the integration layer.

## Status of the supplied AdnMedia identifiers

Two identifiers were supplied privately:

| Reference | Format | Stored in repo? | Verified meaning |
|-----------|--------|-----------------|------------------|
| `ADNMEDIA_IDENTIFIER_1` | 20 hex characters | **No** | **Unknown** |
| `ADNMEDIA_IDENTIFIER_2` | 32 hex characters | **No** | **Unknown** |

What was checked (2026-12-24):

- Public web searches and indexes returned no official AdnMedia content-locker documentation, SDK, embed snippet, dashboard or API.
- `adnmedia.com` (and `adnmedia.nl`, `adnmedia.co`, `adnmedia.net`, `adnmedia.be`, `adnmedia.ro`, `adnmedia.mx`, etc.) belong to unrelated companies or domain-parking landers; no CPA/content-locker service was found under the AdnMedia name.
- The two formats are consistent with many networks' “public ID + secret key” pairs, but **which is which (or whether either is secret, public, publishable, site/locker ID, or API key) cannot be determined without the official documentation**. Treating either as a frontend value could leak a private API credential; treating an API key as a public ID would break authentication. Neither assumption was made.

Consequences in this build:

- Neither value appears anywhere in the repository, built bundles, `netlify.toml` or QA scripts.
- The config only references environment-variable names (`ADNMEDIA_IDENTIFIER_1`, `ADNMEDIA_IDENTIFIER_2`) with `role: null` and `clientSafe: null`.
- The locker is therefore **not connected to a live provider**: `getAdnMediaIntegrationState()` returns `'documentation_required'` and the UI fails closed.

## What is required to make the locker live

1. **Official AdnMedia integration documentation** (URL or PDF from the network / account dashboard) covering:
   - the content-locker embed/JS tag or server-to-server API, including the exact script/API URL and required parameters;
   - what the two supplied identifiers represent (site ID, locker/zone ID, publisher ID, API key/token, postback secret, etc.) and which are safe in browser code;
   - the authorized domains to allow in CSP and the exact allowed call/offer fields;
   - the offer-fetch response shape (title, icon/image, description, requirements, payout/estimate, action URL) and any server-side offer-fetch endpoint;
   - the **official completion verification mechanism** (signed server-side postback, status check endpoint, callback fields and signature algorithm), allowed replay/duplicate-handling rules, and how completion is associated with a specific visitor/claim.
2. **Server-side secret storage** (Netlify environment variables or Netlify Functions) for any identifier classified as private. The token/secret must never ship to the browser.
3. A provider adapter that:
   - fetches offers server-side (or via the documented public embed) and maps only real eligible offers;
   - renders up to four offers via the existing components, with fewer if fewer are returned;
   - verifies completion server-side with signature validation, replay protection and idempotent (single) completion processing;
   - feeds the resulting authoritative state into `AdnMediaLocker` / `AdnMediaVerification`.
4. Add only the documented provider domains to the CSP in `netlify.toml` and re-run tests, build and browser QA.

Until items 1–4 are available, the implemented UI is the correct production-safe behavior: the visitor can go
through CLAIM → username → confirmation → VERIFY and sees the locker stage with an explicit unconfigured state;
**no offer, completion, unlock or delivery is shown or implied**.

## Security / privacy decisions

- No credentials, secrets or supplied identifier values are committed or rendered.
- No third-party scripts are loaded; CSP in `netlify.toml` remains `default-src 'self'` with no external script/connect origins.
- Offer action URLs pass through `safeHttpUrl` (http/https only; `javascript:` / `data:` URLs render a disabled
  “Offer link unavailable” state).
- Offer images are rendered with `alt=""`, `loading="lazy"`, `referrerPolicy="no-referrer"`.
- The popup does not collect passwords, PINs, verification codes or auth data. Username stays in React memory only for the open dialog (cleared on reopen).

## Tests

`npm test` (40 tests) covers the popup journey including the new confirmation stage, validation, focus/scroll/Escape/backdrop behaviour, fail-closed locker, 4-offer rendering with no filler, fewer-than-four rendering, offer selection, selected-offer presentation, safe action links, verification state display, and that the default config has no docs/URLs/identifier values and no network calls. See `docs/TESTING.md`.
