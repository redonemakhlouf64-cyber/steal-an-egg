# Reference Research Report

Research date: December 2026. Reference URL: `https://lionrblx.blogspot.com/?m=1` (desktop and mobile HTML were identical).

## 1. What the reference is

| Property | Finding |
|----------|---------|
| Host | Blogger blog titled "Lionrbxl" (`lionrblx.blogspot.com`) |
| Structure | One custom static page with inline CSS and inline JavaScript; the Blogger feed reports **0 posts** and the blog sitemap is empty |
| Internal pages | None. No navigation bar, sidebar, footer or secondary pages exist in the reference |
| Viewport | Mobile-first single column (~480px max width); the `?m=1` mobile and desktop versions serve the same HTML |
| Title | `Steal An Egg - Exclusive Event Rewards` |
| Theme | Dark navy background (`#060913`), elevated cards (`#0d1324`), neon cyan (`#00e5ff`), violet (`#8b5cf6`), emerald (`#10b981`), amber (`#fbbf24`), rose (`#f43f5e`); Outfit font from Google Fonts |
| Artwork | 24 images in total: 23 reward images + 1 cover/logo (`IMG-2939.png`), all downloaded with HTTP 200 (11 MB total) |

## 2. Content inventory (preserved verbatim)

### Top status strip
- `Server Status: ONLINE (US-East-1)`
- `1,842 Online`

### Hero card
- Logo: `IMG-2939.png` (640×640 cover art)
- Title: `STEAL AN EGG`
- Subtitle: `Official Item Distribution Center 2026`
- Trust badges: `No Password Needed`, `Instant Delivery`, `100% Free`
- Drop banner: `TODAY'S EVENT DROP` / `REMAINING: 14 ITEMS`
- Section title: `Active Private Servers`

### Private servers (2)
| Name | Server ID | Badge | Capacity | Action |
|------|-----------|-------|----------|--------|
| Private Server #1 | `2e9a-4f2b` | `+1 Slot Open` | `0 of 1 people max` | `Join` |
| Private Server #2 | `57eed-4a9d` | `+1 Slot Open` | `0 of 1 people max` | `Join` |

### Search + filter pills
- Placeholder: `Search rewards (e.g. Aurora Gragon, Alien Trail)...`
- Pills: `All Rewards`, `Pets`, `Trails`, `Eggs`
- Empty state copy: `No rewards found matching your search.`

### Catalog — 23 rewards in 3 category sections

**Pets & Event Rewards — 18**

| # | Name | Tag |
|---|------|-----|
| 1 | AURORA GRAGON | NEW DROP |
| 2 | TITAN ZERO | HOT |
| 3 | THE ABOMINABLE | RARE |
| 4 | DOOM TIGER | LIMITED |
| 5 | PRISMATIC BEHEMOTH | MYTHIC |
| 6 | KING PRISMTUSK | EXCLUSIVE |
| 7 | PUMPKIN KING | HOT DROP |
| 8 | VOIDSEER PUMPKIN | RARE |
| 9 | CURSED MONARCH | LIMITED |
| 10 | BONE EMPEROR | EVENT |
| 11 | ZOMBIFIED EMPEROR | EXCLUSIVE |
| 12 | 100K CANDYCORN | FREE DROP |
| 13 | PUMPKIN GOLEM | SPECIAL |
| 14 | SPIRIT WORLD GUARDIAN | MYTHIC |
| 15 | CELESTIAL STARLION | ONLY 2 LEFT |
| 16 | ROYAL SKYWHALE | ONLY 1 LEFT |
| 17 | 67 | — |
| 18 | Experiment #001 | — |

**Trails — 3**

| # | Name | Tag |
|---|------|-----|
| 19 | BROCKODILE TREADMILL | NEW DROP |
| 20 | ALIEN TREADMILL | HOT |
| 21 | ALIEN TRAIL | NEW |

**Eggs — 2**

| # | Name | Tag |
|---|------|-----|
| 22 | ArchAngel Egg | — |
| 23 | World Burner Egg | — |

Each reference card showed: artwork, name, optional status tag, and a `Claim`/claim-style button. There were **no per-item descriptions, stats or lore** in the reference — the recreation does not invent any. Item detail copy is limited to what the catalog actually contains (name, category, tag, catalogue position).

## 3. Visual language captured

- Deep navy page background with cyan/violet radial glows; rounded elevated cards with subtle borders.
- Outfit typeface (self-hosted variable woff2 in the recreation; no Google Fonts request at runtime).
- Gradient pill badges for status tags (pink → violet), cyan→blue primary buttons, emerald claim button gradient.
- Sticky-feeling compact status strip, centered hero, two server cards, then search → pills → grouped card grid.

## 4. Behaviour found in the reference and how it was handled

| Reference behaviour | Decision in the recreation |
|---------------------|---------------------------|
| Live search filtering of cards and category pills | **Recreated** as real, URL-backed search (`?q=`) and category filters; also token matching for "Aurora Dragon" → `AURORA GRAGON` |
| Card claim buttons | **Recreated as navigation** to a real item detail page (`/item/:slug`, `#claim` section) — no dead buttons |
| `Join` on a private server | Opens the same accessible claim popup (username → real Roblox profile confirmation → VERIFY → AdBlueMedia locker stage); `Copy ID` copies the server ID |
| External locker script `https://d1chbu4sfo2xhu.cloudfront.net/lf9beca.js` configured with `var fptWf_gcQ_HBOJEc = {"it":4643645,"key":"e10f4"}` and the inline `_Nl()` loader | **Deliberately NOT recreated.** No third-party locker, CPA network, verification or unlocking code is loaded or referenced |
| "ROBLOX VERIFICATION" modal that asked for a Roblox username | **Deliberately NOT recreated.** Collecting account names to gate a reward is a fake verification pattern |
| "Delivery" generator modal with fake steps, progress and `TRANSFER HELD (Anti-Bot Check)` / `VERIFY & CLAIM ITEM` | **Deliberately NOT recreated.** There is no real delivery pipeline behind it |
| Periodic "live claim" toast cycling through sample usernames and items (about every 9 s) | **Deliberately NOT recreated.** It fabricated live activity |
| Fake "instant delivery" / "remaining items" counters | Copy is preserved only as static reference text in the hero, clearly labelled in docs; the recreation does **not** count down, pretend to deliver, or change these numbers |

## 5. Reviews, limitations and unresolved reference questions

- The reference page is promotional facade around a third-party content locker. Its claims ("Instant Delivery", "100% Free", "REMAINING: 14 ITEMS", "1,842 Online") are static strings and were not backed by any observable service.
- There are no real item descriptions, release dates, rarity data or prices on the reference; none were invented.
- Images: 19 hosted on `i.ibb.co`, 4 on `static.wikia.nocookie.net` (filenames ending `.png` but actually WebP). All are archived verbatim; exact URLs are in `src/data/catalog.json` and `docs/ASSET_INVENTORY.md`.
- The original site has no navigation, detail pages, sitemap or structured data. The recreation adds those as genuine improvements (see README).


## 6. Newer reference inspected — `https://stealaneggs.site/STEAL/` (2026-12-24)

A second reference was supplied specifically for the Content Locker experience. Full findings are in
[docs/CPA_LANDING_RESEARCH.md](CPA_LANDING_RESEARCH.md). Summary:

- Claim buttons call an in-page `openLocker(item, image)` popup: username input (only non-empty validation) →
  fabricated "Locating account / Generating item / Encrypting transfer / Ready to deliver" progress screens →
  a 4:59 countdown and an offer list.
- Offers come from the site's own `api.php` JSON proxy (`url`, `anchor`, `conversion`, `network_icon`,
  `isCustom`); the page shows only `offers.slice(0, 2)`. Offer links point at `jump.offerclk.net`.
- Clicking an offer starts polling `https://dtvpp42hfuyb2.cloudfront.net/public/external/check2.php` every 15 s;
  `isCustom` offers also get a **fake 120 s client-side success timeout**.
- The lead-check endpoint and offer-click host identify an **AdBlueMedia (formerly CPABuild)** locker proxied by
  the reference. No reference code, credentials or offer URLs were copied; our implementation uses the official
  same-origin AdBlueMedia feed and lead-check endpoints server-side, with honest states, our own
  branding/artwork and a fail-closed completion boundary until lead correlation fields are confirmed.
