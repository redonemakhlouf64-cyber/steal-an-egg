# Steal An Egg redesign — "Nest & Turf"

## Direction

Derived from the actual game artwork (gold-striped egg/snake cover art, green
turf, vine-covered golem): warm charcoal earth, egg-shell copper-gold,
muted turf emerald, warm ivory text. The previous cyan/violet-on-navy palette
and its diagonal blue-purple gradients were removed everywhere (tokens,
hard-coded hex/rgba in component styles, theme-color, web manifest).

| Role | Token | Value |
|------|-------|-------|
| Background | `--bg` / `--bg-deep` | `#171310` / `#100d0a` |
| Surfaces | `--surface` … `--surface-3` | `#221c15` → `#382e20` |
| Primary (gold) | `--gold` | `#e09a3c` (soft `#f2c078`) |
| Secondary (emerald) | `--emerald` | `#459c71` |
| Text | `--text` / `--muted` | `#f5eedd` / `#b7a68c` |
| Success / warning / error | `--success` / `--warning` / `--error` | emerald / `#d97742` / `#cf5b4c` |
| Category accents | `--cat-pets/trails/eggs` | gold / emerald / `#d9b44a` |

Radius was tightened (`6/10/14/18/24px`), shadows warmed, primary buttons are
solid gold and claim buttons deep emerald with ivory text. Legacy token names (`--cyan`,
`--violet`, …) remain as aliases mapped to the new palette.

## Signature elements

- Hero: editorial split — copy left, real cover art in an offset gold frame
  right, featured-reward caption, catalog facts strip (real counts).
- Reward cards: 3px category top rule (gold/emerald/gold), warm inset art well.
- Content Locker: one compact centered popup (340px at 360px viewport, 370px
  above, max-height 85dvh, no internal scrolling) over the blurred but visible
  landing page. A single top row shows the real Roblox avatar/username on the
  left and the selected item's real artwork/name (or server fallback icon) on
  the right, with a subtle CSS pickup/float on the artwork that never changes
  layout height (`prefers-reduced-motion` disables it). Directly beneath is the
  exact sentence `Complete one offer below to unlock your selected reward.`
  (server variant: `...selected private server.`), then 58–62px horizontal
  offer rows (real SVG icon, provider title/description, inline Select button;
  selected row shows a small check and inline `Open` link, never a separate
  selected-offer panel), then a single timer line with a genuine clock SVG,
  real countdown to the next 15s server poll and honest state copy. Old
  heading, Account/Reward/Unlock tracker, showcase cards, selectors and
  repeated instructions were removed. Styling is restrained neutral charcoal
  with thin borders and emerald reserved for selection/verification.

Nothing in the locker implies delivery: completion appears only when the
server correlates a real AdBlueMedia lead (still fail-closed, see
`CONTENT_LOCKER_INTEGRATION.md`).

## GitHub design skills researched

- `anthropics/skills` → `frontend-design` (Apache-2.0 terms in repo):
  subject-grounded palette/typography, token-first plan, one memorable
  element, sparing purposeful motion, screenshot critique. **Adopted as
  principles.**
- `pbakaus/impeccable` (Apache-2.0): anti-pattern catalogue (cyan-on-dark,
  purple-blue gradients, gradient text, uniform card kits), craft floor,
  redesign-replaces-identity framing. **Adopted as principles/checklist.**
- Also reviewed: `samber/cc-skills` frontend-design-deslop, `RealTask/MAX-DESIGN`,
  `plugin87/ux-ui-agent-skills`. Not installed/executed — no code, dependencies
  or branding were copied; only design principles were reused.

## Reference domain

All visitor-facing references/links to the former reference domain were
removed from `src/`, the footer, and the built output (`verify:dist` now
fails if it appears in `dist/`). Historical notes remain only in internal
research docs under `docs/`.

## Known limitations

- AdBlueMedia completion verification remains fail-closed until a real
  `check2.php` lead sample confirms correlation fields (unchanged).
- Local Playwright screenshots are unavailable on Android; visual QA runs via
  the GitHub Actions `visual-qa.yml` workflow against production.
