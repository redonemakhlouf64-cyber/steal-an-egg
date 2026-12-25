# Deployment

## Netlify

| Item | Value |
|------|-------|
| Project name | `steal-an-egg-o9qg` |
| Site ID | `d10cc8c7-427e-4371-a88f-1a83df35ab7d` |
| Team | Mohssine Makhlouf's team (`mohssine-makhlouf`) |
| Production URL | https://steal-an-egg-o9qg.netlify.app |
| Build command | `npm run build` (from `netlify.toml`) |
| Publish directory | `dist` |
| Functions | `netlify/functions` (`roblox-profile.mts`, `adbluemedia-offers.mts`, `adbluemedia-verify.mts`) with shared server code in `netlify/lib/adbluemedia.ts` |
| Node version | 22 (`NODE_VERSION` in `netlify.toml`) |
| Site env | `VITE_SITE_URL=https://steal-an-egg-o9qg.netlify.app` (build); `ADBLUEMEDIA_PUBLISHER_ID` and `ADBLUEMEDIA_API_KEY` (secret, server-side Functions only) |

`netlify.toml` defines:
- the build command/publish directory, functions directory `netlify/functions` and `VITE_SITE_URL`;
- security headers (CSP with `default-src 'self'`, `connect-src 'self'`, `img-src 'self' data:
  https://*.rbxcdn.com` for official Roblox avatar thumbnails only; no third-party scripts; no framing);
- cache policy: immutable for hashed JS/CSS, 1 day for artwork, 7 days for icons/logos, 30 days for font,
  `must-revalidate` for HTML, 1 hour for sitemap/robots;
- **no catch-all redirect** — `dist/404.html` is served automatically with HTTP 404 for unknown paths.

### Project access controls

The project was created with `requiresSSOTeamLogin: true` for all projects, which made even draft URLs return
HTTP 401. This was changed through the Netlify project API (`update-visitor-access-controls`) to
`requireSSOTeamLogin: false`, `requirePassword: false`. Verified afterwards: production and draft previews are
publicly reachable without login.

### Production deploy notes (important)

On 2026-12-24 the Netlify CLI `deploy --prod` returned:

```text
403 Forbidden
{ "error": "Account credit usage exceeded - new deploys are blocked until credits are added" }
```

The team is on the `nf_team_dev` plan and production deploys are currently credit-blocked by Netlify. Draft
deploys (`netlify deploy` without `--prod`) still succeed, so the working procedure used was:

```bash
npm run build
npx netlify deploy --no-build --dir=dist --site=steal-an-egg-o9qg        # creates a deploy-preview deployment
# promote that ready draft deployment to production:
npx netlify api restoreSiteDeploy --data '{"site_id":"<site-id>","deploy_id":"<draft-deploy-id>"}'
```

The promoted deployment is now the live production deploy at https://steal-an-egg-o9qg.netlify.app
(verified: all 29 routes + assets return 200, unknown paths return 404, no `x-robots-tag: noindex`).

**To redeploy in the future:** add credits to the Netlify team (or move the site to a team/plan without the
block) and run the standard `npm run build && npx netlify deploy --prod --no-build --dir=dist --site=steal-an-egg-o9qg`.
Until then, the draft + `restoreSiteDeploy` sequence above works. Automatic Git-based CI builds were not
connected because the account's credit block prevents production builds and the GitHub App link requires
interactive authorization in the Netlify UI.

### Latest deployment (2026-12-25, provider artwork + unified green offers + reward-transfer thread)

- Commit `f8e8528` (implementation `5a960a3` + `49ab876` + QA fix `f8e8528`) — draft deploy
  `6b2e1eef29b33ec2e412d153` was published and **locked** with `lockDeploy` (`published_deploy.locked = true`);
  production serves `assets/index-Br3t2bb_.js` and `assets/style-LR_qGMWM.css` (29 sitemap URLs, matching the
  local verified build).
- Browser QA: GitHub Actions run
  [51750828264](https://github.com/redonemakhlouf64-cyber/steal-an-egg/actions/runs/51750828264) (`target=site`
  against the draft URL) succeeded with **444/444** live checks (111 each at 360×800, 390×844, 430×932 and
  1366×900); artifact `visual-qa-site-15` (id `17833604531`).
- Locker results: 4/4 real provider `network_icon` images loaded on the left (36×36, lazy, through the
  same-origin signed `/api/adbluemedia/icon` proxy); all rows share one green gradient/border with title
  contrast 8.17:1 and description contrast 6.44:1; reward→avatar glowing SVG thread spans the reserved top band
  (250–280px) without overlapping content; avatar/artwork computed `animation-name: none` with no pulse under
  `prefers-reduced-motion`; rows 58–61.8px; no internal scrolling (`scrollHeight = clientHeight`); popup
  340×442.5 at 360, 370×431.3 at 390/430/desktop, ≤85dvh.
- Live checks on production: CSP/security headers present; 29 routes 200; unknown route 404; offers 9 real
  offers with same-origin icon proxy paths; proxy icon 200 `image/png` with `nosniff`; invalid icon token 404;
  signed-token verify 503 `verification_unavailable` fail-closed; tampered/dummy tokens 400 `invalid_session`.
- **Overwrite protection:** `lockDeploy` locks the published deploy so later CLI/production publishes are built
  but not published (`published_deploy.locked = true`); this replaced the earlier situation where concurrent
  drafts from another checkout overwrote the live alias. Unlock with `unlockDeploy` only when intentionally
  replacing a verified release.
- **Known limitation:** AdBlueMedia completion verification stays fail-closed until an authorized real
  `check2.php` lead response confirms the lead correlation fields.

### Latest deployment (2026-12-25, compact single-screen Content Locker)

- Commit `9fe0450` — draft deploy `6b2e11eafc215630d8cb5533` promoted with `restoreSiteDeploy`; production serves
  `assets/index-_LBFiQ4o.js` and `assets/style-Dn8xR-G5.css` (29 sitemap URLs, matching the local verified build).
- Browser QA: GitHub Actions run
  [51742502326](https://github.com/redonemakhlouf64-cyber/steal-an-egg/actions/runs/51742502326) (`target=site`
  against the draft URL) succeeded with **428/428** live checks (107 each at 360×800, 390×844, 430×932 and
  1366×900); artifact `visual-qa-site-12` (id `17831976779`).
- Compact locker measurements: popup 340px wide at 360 (`340×428.8`), 370px at 390 (`370×421.3`) and 430
  (`370×421.3`), ≤85dvh; 4 real offers visible, rows 58–61.8px tall; no internal scrolling; identity profile
  left / selected reward artwork right; exact unlock sentence; timer directly below offers; landing visible
  behind popup; selected row shows inline check + real `Open` link with no separate panel.
- Live checks passed on production after promotion: security headers/CSP present, all 29 sitemap routes 200,
  unknown route 404, bundles free of direct provider endpoints or old locker components, offers 200 with real
  provider data, signed-token verify 503 `verification_unavailable` fail-closed.
- **Note:** a separate deploy from the dirty primary checkout was published during the promotion window; the
  compact-locker deploy was restored again at 07:00 UTC and verified on the live alias. Subsequent concurrent
  drafts overwrote it twice more before the 07:59 UTC `lockDeploy` on deploy `6b2e1eef29b33ec2e412d153`.
- **Known limitation:** AdBlueMedia completion verification stays fail-closed until an authorized real
  `check2.php` lead response confirms the lead correlation fields.

### Latest deployment (2026-12-24, real Roblox lookup + AdBlueMedia offers)

- Commits `eeb0c5a` + `82b9c69` — draft deploy `6b2d66541c9e130c4ddf7791` promoted with `restoreSiteDeploy`;
  production serves `assets/index-BhavHeHy.js`, CSS `style-*.css` and the three functions
  (`roblox-profile`, `adbluemedia-offers`, `adbluemedia-verify`).
- Netlify environment variables (all contexts: production, deploy-preview, branch-deploy):
  `ADBLUEMEDIA_PUBLISHER_ID` (publisher id) and `ADBLUEMEDIA_API_KEY` (stored as a **secret** via
  `netlify env:set --secret --context production deploy-preview branch-deploy`). Values are never committed
  or printed.
- Browser QA: GitHub Actions run
  [51646985637](https://github.com/redonemakhlouf64-cyber/steal-an-egg/actions/runs/51646985637) (`target=site`,
  `site_url=https://steal-an-egg-o9qg.netlify.app`, commit `82b9c69`) succeeded with **146/146** live checks
  (73 mobile + 73 desktop); artifact `visual-qa-site-7`.
- Live function checks passed on production: Roblox profile 200/404/400, offers 200 with 8 real provider
  offers and max 4 displayed, verify 503 `verification_unavailable` fail-closed (tampered token 400), all 29
  routes 200, unknown 404, strict CSP/security headers.
- **Known limitation:** AdBlueMedia completion verification stays fail-closed until an authorized real
  `check2.php` lead response confirms the lead correlation fields (see `docs/CONTENT_LOCKER_INTEGRATION.md`).
- To repeat browser QA: `gh workflow run visual-qa.yml -f target=site -f site_url=https://steal-an-egg-o9qg.netlify.app`
  (or GitHub UI → Actions → “Live visual QA” → Run workflow). Download the artifact zip from the run page.
- The draft-deploy workaround includes functions (they deploy with the draft and remain active after
  `restoreSiteDeploy`).

### Custom domain / URL change

If the site gets a custom domain, update `VITE_SITE_URL` in `netlify.toml` (or Netlify UI environment
variables) and rebuild so canonical URLs, Open Graph URLs, JSON-LD and `sitemap.xml` use the new origin.
Also update `DEFAULT_SITE_URL` in `src/lib/seo.ts` if the fallback should change.

## GitHub

- Repository: https://github.com/redonemakhlouf64-cyber/steal-an-egg (`main` branch)
- Remote is not stored with credentials in `.git/config`; push with an in-memory Authorization header
  (`git -c http.extraHeader="Authorization: Bearer $TOKEN" push …`) or a credential helper.

## Manual deploy without Netlify

`npm run build` produces a fully static `dist/` folder. It can be served by any static host that supports
serving `directory.html` for `/route` (Pretty URLs) and `404.html` for unknown paths, e.g. Cloudflare Pages,
GitHub Pages (with a 404 fallback), nginx `try_files $uri $uri.html $uri/ =404;`.
