# CPA Landing Page & Content Locker Research

Research date: 2026-12-24. Sources were inspected read-only with HTTP fetching and (in GitHub Actions) headless
Chromium via Playwright. No source code, credentials, publisher configuration or offer links from either
reference were copied into this project.

## 1. References inspected

| Reference | Role |
|-----------|------|
| `https://lionrblx.blogspot.com/?m=1` | Original catalog reference used for branding, catalog, order and artwork |
| `https://stealaneggs.site/STEAL/` | Newer reference supplied for studying the Content Locker experience |

## 2. Newer reference (`stealaneggs.site/STEAL/`) — what it does

### Landing and CLAIM
- Single-page item grid with `.shop-item` cards (name, artwork, category) and a `Claim!` button on each card.
- Clicking a card or its `Claim!` button calls `openLocker(itemName, itemImg)`, which resets and opens
  `#gen-modal` (a centered modal) with the chosen item name + artwork preview and a username field.

### Username step
- `#gen-username-input` + `#gen-btn-start`; empty input shows `Please enter your Roblox username.` in `#gen-error`.
- **No format/length validation beyond non-empty** on the username.
- On submit it calls a third-party avatar lookup (`/tiktok/api/roblox/userinfo/<username>` on an unrelated
  host) and then displays an animated “Locating account → Generating item → Encrypting transfer → Ready to
  deliver” progress screen with fake progress steps, while the UI claims to be encrypting/transferring the item.

### Offers / Content Locker
- After a fixed timer the third screen (`#gen-screen-3`) shows a transfer panel and loads offers from the
  site's own `api.php` proxy (`GET`, JSON array).
- Observed offer object keys: `url`, `anchor`, `conversion`, `network_icon`, `isCustom`.
- The UI renders only `offers.slice(0, 2)` — i.e. **at most two offer cards**, each with icon, title
  (`anchor`), description (`conversion`), and a “Verify” strip; cards open in a new tab.
- A displayed countdown (`#gen-timer`, starts at 4:59) starts on entering the offer screen.

### Verification / completion
- Clicking an offer starts `startLeadCheck()`, which sets “Task opened. Waiting for completion…” and polls
  `https://dtvpp42hfuyb2.cloudfront.net/public/external/check2.php?testing=0&callback=?` every 15 seconds via
  JSONP. When the returned array has any lead, it shows “Verification Successful!” and replaces the timer/offer
  area with a generic “Item added … check in-game” message.
- For offers flagged `isCustom`, the script also sets a **120-second client-side timeout** that runs the same
  success UI without contacting any provider (`customUnlockTimeout = setTimeout(unlockSuccess, 120000)`).

### Provider identification
- `check2.php` on `dtvpp42hfuyb2.cloudfront.net` is a public endpoint of the same CPABuild-family locker
  infrastructure previously seen in the older reference's obfuscated script (`lf9beca.js`), and the returned
  offer URLs point at `jump.offerclk.net`.
- **Conclusion:** the newer reference's locker is a CPABuild / AdBlueMedia-style integration wrapped behind the
  site's own PHP proxy (`api.php`). **No AdnMedia script, domain, API, identifier or callback was observed**
  on either reference.
- Its `api.php` offer-fetch code and its client-side polling/pseudo-unlock code are reference-specific and
  were not copied. No credentials or publisher IDs from the reference were reused.

### What we intentionally did not reproduce
- Fake “Locating account / Generating item / Encrypting transfer / Ready to deliver” progress and timers.
- Third-party avatar lookup using a visitor-entered username.
- Displayed expiry countdown not tied to any real offer session.
- Client-side 120-second “success” timeout for custom offers (fake completion).
- Hard-coded two-offer limit: our locker renders **all eligible offers** supplied by the provider, showing four
  together when four are available and fewer when fewer are returned.
- Claiming an item was “added” from a client-side check without server-side verification.

## 3. Equivalent experience implemented in our landing page

| Visitor step | Implemented behaviour |
|--------------|-----------------------|
| Opens landing | Our own Steal An Egg hero/catalog/servers (own branding, own archived artwork) |
| Selects an item | Hero CLAIM targets featured reward; each reward card/item page has its own `Claim <name>`; servers have `Join` |
| Clicks CLAIM | One centered popup (`ClaimDialogProvider`) opens over the landing; scroll locked, focus trapped |
| Enters username | Required, 3–20 chars, letters/digits/underscore; inline errors; privacy note; real public Roblox profile lookup via same-origin function (avatar, username, display name, User ID) |
| Next stage | Confirmation showing **our selected item artwork + name** and the real Roblox profile (avatar, username, display name, User ID) |
| Clicks VERIFY | AdBlueMedia Content Locker stage opens in the centered modal; landing remains mounted/visible behind it |
| Offers | Only real offers from the AdBlueMedia feed via same-origin `/api/adbluemedia/offers`; max 4 shown from the provider response; selected offer highlighted with the provider link; other offers remain selectable; offer list scrolls independently |
| Completion | Only authoritative server-side AdBlueMedia lead verification would unlock; currently fail-closed (`verification_unavailable`) because correlation fields are unconfirmed — no fake progress, timer or click-alone unlock |
| Closes | X button, Escape, or backdrop press; closes with animation, restores scroll and focus to the trigger |

The selected item and username persist through all stages and are cleared on the next open.

## 4. Provider status

The user's authorized **AdBlueMedia** Publisher User ID and Offers API key are configured server-side in
Netlify Functions. Real Roblox public profiles and real offers load in production (max 4 displayed), but
completion verification remains **fail-closed** until a real `check2.php` lead response confirms which
fields correlate the visitor session (`s1`), reward/server (`s2`) and selected offer. The provider boundary is
isolated in `netlify/lib/adbluemedia.ts` and `src/components/locker/AdBlueMediaConfig.ts`, with details in
`docs/CONTENT_LOCKER_INTEGRATION.md`. The dedicated GitHub Actions workflow
(`.github/workflows/visual-qa.yml`) captures both the newer reference flow (`scripts/qa/stealaneggs-research.mjs`)
and our deployed journey (`scripts/qa/site-journey.mjs`) on mobile and desktop for evidence.
