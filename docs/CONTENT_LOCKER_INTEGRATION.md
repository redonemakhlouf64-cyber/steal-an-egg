# Content Locker Integration Guide

The Content Locker is intentionally **not implemented** in this build. What exists is an isolated
reserved placeholder component that can be hidden, resized, repositioned or removed without touching
catalog or page code.

Nothing in this repository verifies visitors, collects usernames/passwords, loads third-party locker
scripts, or pretends to deliver rewards.

## Where the placeholder lives

| File | Purpose |
|------|---------|
| `src/components/locker/ContentLockerPlaceholder.tsx` | The only component that renders a locker area. Pure, prop-driven, no network calls |
| `src/components/locker/lockerConfig.ts` | Global defaults (visibility, position, dimensions, copy) |
| `src/components/locker/index.ts` | Public exports |
| `src/components/item/ClaimPanel.tsx` | Call site 1: the `#claim` panel on every `/item/:slug` page |
| `src/components/ui/ClaimDialog.tsx` | Call site 2: the dialog opened by **Join** on private server cards (rendered in a portal, `height="250px"`) |

## Configuration

Edit `contentLockerConfig` in `src/components/locker/lockerConfig.ts`, or pass any of these as props
to `<ContentLockerPlaceholder />` (props override the global config):

| Prop | Type | Default | Effect |
|------|------|---------|--------|
| `hidden` | `boolean` | `false` | `true` removes the placeholder entirely (nothing rendered) |
| `showMessage` | `boolean` | `true` | `false` keeps the reserved box but hides the icon/title/message/note |
| `position` | `'inline' \| 'sticky' \| 'overlay'` | `'inline'` | `inline` flows in the host card; `sticky` pins below the header while scrolling the item page; `overlay` sticks to the bottom of the viewport with a shadow |
| `width` | CSS length string | `'100%'` | Panel width, capped at `100%` of its host via `width: min(var(--locker-width), 100%)` |
| `height` | CSS length string | `'270px'` | Minimum height of the reserved area (e.g. `'420px'`) |
| `eyebrow` | `string` | `'Reserved area'` | Small label in the placeholder's top bar |
| `title` | `string` | `'Reward delivery is not available yet'` | Heading shown when `showMessage` is true |
| `message` | `string` | explains the locker is not configured | Body copy |
| `note` | `string` | one-line follow-up | Secondary line |
| `id`, `className`, `children` | — | — | Extra anchor id, class, or custom content inside the message body |

Examples:

```tsx
// Hide it everywhere without deleting code
<ContentLockerPlaceholder hidden />

// Reserve a tall sticky panel inside the item claim card
<ContentLockerPlaceholder position="sticky" width="480px" height="420px" />

// Keep the box, hide the explanatory copy
<ContentLockerPlaceholder showMessage={false} />
```

CSS custom properties used by the component: `--locker-width`, `--locker-height`. Styles live in
`src/styles/pages.css` under the `ContentLockerPlaceholder` section.

## Integrating a real locker later

When a specific, legitimate locker specification (provider, script URL, allowed configuration,
verification rules, privacy/consent requirements) is supplied:

1. **Create a dedicated component**, e.g. `src/components/locker/ContentLockerSlot.tsx`, that renders
   the provider's approved embed exactly as specified.
2. **Swap it in at the call sites** — `ClaimPanel.tsx` and/or `ClaimDialog.tsx` — or replace the body
   of `ContentLockerPlaceholder.tsx` behind the existing props. Keep page components unaware of the
   provider.
3. **Update `scripts/verify-dist.mjs`** if the integration needs additional CSP entries in
   `netlify.toml` (`script-src`, `frame-src`, `connect-src`, …). The current CSP is
   `default-src 'self'` and deliberately blocks third-party scripts.
4. **Add tests** covering the new component's loading/failure states and update
   `src/test/app.test.tsx`, which currently asserts that no third-party locker script is present on
   item pages.
5. **Do not** reintroduce account-credential prompts, fake progress/anti-bot messages, fake live-claim
   toasts, or automatic reward-delivery claims unless a real backend actually performs that work.
6. If the integration affects SEO or consent, keep the placeholder's `hidden` switch so the feature
   can be disabled quickly by config.

## Acceptance checklist before shipping any locker

- [ ] Provider terms and privacy/consent requirements reviewed and documented.
- [ ] No fake verification, fake delivery steps, or fabricated live activity.
- [ ] CSP / `netlify.toml` headers updated intentionally, with the exact provider domains only.
- [ ] `npm test`, `npm run build`, `npm run verify:dist` pass.
- [ ] The placeholder copy in `lockerConfig.ts` is updated or the placeholder is removed.
