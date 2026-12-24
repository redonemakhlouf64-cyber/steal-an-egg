/**
 * Browser journey QA for the deployed site (GitHub Actions + Playwright Chromium).
 *
 * Runs the real visitor flow on mobile (390x844) and desktop (1366x900):
 *   landing -> CLAIM -> username popup (validation) -> real Roblox public
 *   profile lookup/review -> VERIFY -> AdBlueMedia Content Locker with real
 *   same-origin offers -> select an offer (without opening external links) ->
 *   close/Escape/backdrop -> reward card, item page and private-server entries.
 *
 * Only public test accounts are looked up. No offer link is clicked in QA so no
 * conversion/lead is created and no third-party host is contacted. Results and
 * screenshots are written under qa-artifacts/site-journey/.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const OUT = path.join('qa-artifacts', 'site-journey');
const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: 'desktop', width: 1366, height: 900, isMobile: false, hasTouch: false, deviceScaleFactor: 1 },
];

function createRecorder() {
  const checks = [];
  function check(label, condition, details = '') {
    checks.push({ label, ok: Boolean(condition), details: String(details ?? '') });
    if (!condition) console.error(`  ✗ ${label}${details ? ` — ${details}` : ''}`);
  }
  return { checks, check };
}

function lower(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

async function noHorizontalOverflow(page, viewportName) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  })).then(({ scrollWidth, innerWidth }) => ({ ok: scrollWidth <= innerWidth + 1, scrollWidth, innerWidth, viewportName }));
}

async function imageLoaded(locator) {
  return locator
    .evaluate(async (img) => {
      try {
        await img.decode();
      } catch {
        /* fall through to naturalWidth */
      }
      return img.complete && img.naturalWidth > 0;
    })
    .catch(() => false);
}

async function waitForLockerSettled(dialog) {
  await dialog.locator('[data-component="ContentLockerIntegration"]').waitFor({ state: 'attached', timeout: 10000 });
  await dialog.page().waitForFunction(
    () => {
      const region = document.querySelector('.claim-dialog [data-component="ContentLockerIntegration"]');
      const state = region?.getAttribute('data-state');
      return state && state !== 'loading';
    },
    null,
    { timeout: 30000 },
  );
}

async function summaryFitsDialog(dialog) {
  return dialog.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const chips = [...el.querySelectorAll('.claim-locker-summary > *')].map((chip) => {
      const rect = chip.getBoundingClientRect();
      return {
        text: (chip.textContent ?? '').trim().slice(0, 60),
        within: rect.left >= box.left - 1 && rect.right <= box.right + 1 && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1,
      };
    });
    return { ok: chips.length > 0 && chips.every((chip) => chip.within), chips };
  });
}

async function runViewport(browser, siteUrl, viewport) {
  const label = viewport.name;
  const { checks, check } = createRecorder();
  const consoleErrors = [];
  const injectedHudBlocked = [];
  const pageErrors = [];
  const requestHosts = new Set();
  const requestedScripts = [];
  const verifyRequests = [];

  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: viewport.isMobile,
    hasTouch: viewport.hasTouch,
    deviceScaleFactor: viewport.deviceScaleFactor,
  });
  const page = await context.newPage();

  // Delay only the first lookup briefly so the real loading stage can be observed.
  let delayNextLookup = true;
  await page.route('**/api/roblox/profile*', async (route) => {
    if (delayNextLookup) {
      delayNextLookup = false;
      await new Promise((resolve) => setTimeout(resolve, 700));
    }
    await route.continue();
  });

  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const source = msg.location()?.url || '';
    const text = msg.text();
    // Netlify injects /.netlify/scripts/hud into HTML on its free tier; our strict
    // CSP correctly blocks its inline bootstrap. That is environment noise, not a
    // site error, and is reported separately.
    if (
      /Content Security Policy/i.test(text) &&
      /inline script/i.test(text) &&
      (/\.netlify\/scripts\/hud/.test(source) ||
        source === 'about:srcdoc' ||
        /BkKP2XO6WOEc3kXOiLr2ZoY83hamalKjPY9xBcbXVuw=/.test(text))
    ) {
      injectedHudBlocked.push(`${text} @ ${source}`);
      return;
    }
    consoleErrors.push(`${text}${source ? ` @ ${source}` : ''}`);
  });
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('request', (request) => {
    try {
      const url = new URL(request.url());
      if (url.protocol.startsWith('http')) requestHosts.add(url.host);
      if (request.resourceType() === 'script') requestedScripts.push(request.url());
      if (url.pathname === '/api/adbluemedia/verify') verifyRequests.push(request.url());
    } catch {
      /* ignore non-URL requests */
    }
  });

  const shot = (name) => page.screenshot({ path: path.join(OUT, `${label}-${name}.png`) });
  const dialog = page.locator('[data-component="ClaimDialog"] .claim-dialog');
  const primaryAction = page.locator('[data-testid="hero-claim"]');

  // ── 1. Landing ──────────────────────────────────────────────────────────
  await page.goto(`${siteUrl}/`, { waitUntil: 'networkidle', timeout: 60000 });
  check(`[${label}] landing title contains Steal An Egg`, (await page.title()).includes('Steal An Egg'), await page.title());
  check(`[${label}] hero h1 is visible`, await page.getByRole('heading', { level: 1, name: 'Steal An Egg' }).isVisible());
  check(`[${label}] hero CLAIM button visible`, await primaryAction.isVisible(), await primaryAction.innerText());
  const landingHtml = await page.content();
  check(`[${label}] no visitor-facing reference domain in markup`, !/lionrblx|blogspot/i.test(landingHtml));
  const referenceLinks = await page.locator('a[href*="blogspot"], a[href*="lionrblx"]').count();
  check(`[${label}] no visitor-facing link to reference domain`, referenceLinks === 0, `count=${referenceLinks}`);
  const heroVisualVisible = await page.locator('.hero__poster').isVisible();
  check(`[${label}] hero artwork frame visible`, heroVisualVisible);
  const heroRailOverlap = await page.evaluate(() => {
    const rail = document.querySelector('.hero__rail');
    const lede = document.querySelector('.hero__lede');
    if (!rail || !lede) return 'missing rail or lede';
    const r = rail.getBoundingClientRect();
    const l = lede.getBoundingClientRect();
    const overlaps = r.width > 0 && r.height > 0 && r.left < l.right && r.right > l.left && r.top < l.bottom && r.bottom > l.top;
    return overlaps ? `rail=${JSON.stringify(r)} lede=${JSON.stringify(l)}` : '';
  });
  check(`[${label}] hero rail does not overlap hero copy`, heroRailOverlap === '', heroRailOverlap);
  const landingOverflow = await noHorizontalOverflow(page, label);
  check(`[${label}] landing has no horizontal overflow`, landingOverflow.ok, JSON.stringify(landingOverflow));
  await shot('01-landing');

  // ── 2. CLAIM → username popup ───────────────────────────────────────────
  await primaryAction.click();
  await dialog.waitFor({ state: 'visible', timeout: 10000 });
  check(`[${label}] popup opens with aria-modal`, (await dialog.getAttribute('aria-modal')) === 'true');
  check(`[${label}] popup stage is username`, (await dialog.getAttribute('data-stage')) === 'username');
  check(`[${label}] popup title names selected reward`, lower(await dialog.locator('#claim-dialog-title').innerText()).includes('claim aurora gragon'));
  check(`[${label}] landing stays mounted behind popup`, await page.locator('main#main-content').isVisible());
  check(`[${label}] landing h1 still present while popup open`, (await page.locator('h1').count()) === 1);
  const input = page.locator('#claim-username');
  await input.waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.activeElement?.id === 'claim-username', null, { timeout: 3000 }).catch(() => undefined);
  check(`[${label}] username input focused`, await input.evaluate((el) => el === document.activeElement));
  check(`[${label}] body scroll locked`, (await page.evaluate(() => document.body.style.overflow)) === 'hidden');
  await shot('02-username-popup');

  // validation: empty
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const alert = dialog.getByRole('alert');
  check(`[${label}] empty username error shown`, (await alert.innerText()).includes('Enter your Roblox username'), await alert.innerText());
  await shot('03-username-error');

  // validation: too short
  await input.fill('ab');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  check(`[${label}] short username error shown`, (await alert.innerText()).includes('at least 3 characters'), await alert.innerText());

  // validation: invalid characters
  await input.fill('bad name!');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  check(`[${label}] invalid character error shown`, (await alert.innerText()).includes('letters, numbers and underscores'), await alert.innerText());
  check(`[${label}] invalid submit does not reach confirmation`, (await dialog.getAttribute('data-stage')) === 'username');

  // valid public test account → real lookup loading → Roblox profile review
  await input.fill('Roblox');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.claim-dialog')?.getAttribute('data-stage') === 'lookup', null, { timeout: 3000 }).catch(() => undefined);
  check(`[${label}] lookup loading stage shown`, (await dialog.getAttribute('data-stage')) === 'lookup');
  const lookup = dialog.getByTestId('claim-lookup');
  check(`[${label}] lookup shows spinner while waiting for Roblox`, (await lookup.locator('.roblox-spinner').count()) === 1);
  await shot('04-lookup-loading');

  const review = dialog.getByTestId('claim-review');
  await review.waitFor({ state: 'visible', timeout: 30000 });
  check(`[${label}] confirmation stage shown after lookup`, (await dialog.getAttribute('data-stage')) === 'review');
  const reviewText = lower(await review.innerText());
  check(`[${label}] confirmation shows selected item`, reviewText.includes('aurora gragon') && reviewText.includes('selected item'));
  check(`[${label}] confirmation shows Roblox brand + account found`, reviewText.includes('roblox') && reviewText.includes('account found'));
  check(`[${label}] confirmation shows actual username + display name`, reviewText.includes('roblox username') && reviewText.includes('display name'));
  check(`[${label}] confirmation shows Roblox User ID 1`, reviewText.includes('roblox user id') && (await review.getByTestId('roblox-profile').innerText()).includes('1'));
  const profileAvatar = review.getByTestId('roblox-profile').locator('.roblox-profile__avatar-img');
  const avatarSrc = (await profileAvatar.count()) === 1 ? await profileAvatar.getAttribute('src') : '';
  check(`[${label}] real Roblox avatar URL from rbxcdn shown`, /^https:\/\/[^/]+\.rbxcdn\.com\//.test(avatarSrc ?? ''), avatarSrc ?? 'missing');
  check(`[${label}] Roblox avatar image loaded`, await imageLoaded(profileAvatar));
  const selectedItem = review.getByTestId('claim-selected-item');
  check(`[${label}] confirmation shows reward artwork`, (await selectedItem.locator('img').getAttribute('src')) === '/assets/images/aurora-gragon-320.webp');
  check(`[${label}] reward artwork loaded`, await imageLoaded(selectedItem.locator('img')));
  check(`[${label}] locker not rendered before VERIFY`, (await dialog.locator('[data-component="ContentLockerIntegration"]').count()) === 0);
  await shot('05-confirmation');

  // ── 3. VERIFY → AdBlueMedia Content Locker stage over the landing ────────
  await review.getByRole('button', { name: 'Verify', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.claim-dialog')?.getAttribute('data-stage') === 'locker');
  const lockerHeading = (await dialog.locator('#claim-dialog-title').innerText()).trim();
  check(`[${label}] locker stage heading is Unlock Your Reward`, lower(lockerHeading) === 'unlock your reward', lockerHeading);
  const lockerEyebrow = lower(await dialog.locator('.locker-heading__eyebrow').innerText());
  check(`[${label}] locker eyebrow names the selected claim`, /claiming:? aurora gragon/.test(lockerEyebrow), lockerEyebrow);
  const stepsText = lower(await dialog.locator('.locker-steps').innerText());
  check(`[${label}] progress indicator shows Account, Reward and Unlock`, stepsText.includes('account') && stepsText.includes('reward') && stepsText.includes('unlock'), stepsText);
  const showcase = dialog.locator('[data-component="RewardShowcase"]');
  check(`[${label}] selected reward showcase visible at top`, await showcase.isVisible());
  const showcaseText = lower(await showcase.innerText());
  check(`[${label}] showcase shows actual selected reward name and waiting copy`, showcaseText.includes('aurora gragon') && showcaseText.includes('your reward is waiting!'), showcaseText);
  const showcaseImg = showcase.locator('img');
  check(`[${label}] showcase uses actual selected reward artwork`, (await showcaseImg.getAttribute('src')) === '/assets/images/aurora-gragon-320.webp', (await showcaseImg.getAttribute('src')) ?? 'missing');
  check(`[${label}] showcase artwork loaded`, await imageLoaded(showcaseImg));
  check(`[${label}] showcase renders animated layers`, (await showcase.locator('.reward-showcase__float').count()) === 1 && (await showcase.locator('.reward-showcase__art').count()) === 1 && (await showcase.locator('.reward-showcase__particle').count()) >= 4);
  check(`[${label}] showcase tier is derived from selected reward tag`, (await showcase.getAttribute('data-tier')) === 'uncommon', (await showcase.getAttribute('data-tier')) ?? 'missing');
  check(`[${label}] showcase does not claim delivery`, !/delivered|added to your account|sent to roblox/i.test(showcaseText), showcaseText);
  const lockerSummary = lower(await dialog.locator('.claim-locker-summary').innerText());
  check(`[${label}] locker stage keeps username, user ID and selected item`, lockerSummary.includes('roblox') && lockerSummary.includes('id 1') && lockerSummary.includes('aurora gragon'), lockerSummary);
  const lockerSummaryFit = await summaryFitsDialog(dialog);
  check(`[${label}] locker summary chips stay inside the modal`, lockerSummaryFit.ok, JSON.stringify(lockerSummaryFit));
  const region = dialog.locator('[data-component="ContentLockerIntegration"]');
  check(`[${label}] AdBlueMedia integration region rendered inside locker modal`, (await region.count()) === 1);
  check(`[${label}] AdBlueMedia provider identified`, (await region.getAttribute('data-provider')) === 'adbluemedia');
  check(`[${label}] landing remains visible behind locker modal`, await page.locator('main#main-content').isVisible());
  check(`[${label}] h1 still mounted while locker open`, (await page.locator('h1').count()) === 1);

  await waitForLockerSettled(dialog);
  const regionState = await region.getAttribute('data-state');
  check(`[${label}] AdBlueMedia locker loaded real offers state`, regionState === 'ready', `state=${regionState} text=${lower(await region.innerText()).slice(0, 180)}`);
  check(`[${label}] AdBlueMedia locker component mounted`, (await region.locator('[data-component="AdBlueMediaLocker"]').count()) === 1);

  if (regionState === 'ready') {
    const offerCards = region.locator('[data-component="AdBlueMediaOfferCard"]');
    const offerCount = await offerCards.count();
    check(`[${label}] real provider offers shown (1–4)`, offerCount > 0 && offerCount <= 4, `count=${offerCount}`);
    if (offerCount > 0) {
      const firstCard = offerCards.first();
      const title = (await firstCard.locator('.adn-offer__title').innerText()).trim();
      const description = (await firstCard.locator('.adn-offer__description').innerText().catch(() => '')).trim();
      check(`[${label}] offer data comes from provider (title present)`, title.length > 0, title);
      check(`[${label}] offer shows provider conversion text`, description.length > 0, description);
      await shot('06-locker-offers');

      await firstCard.getByRole('button', { name: /^Select Offer:/ }).click();
      check(`[${label}] selecting an offer highlights it`, (await firstCard.getAttribute('data-selected')) === 'true' && (await firstCard.getAttribute('class'))?.includes('is-selected') === true);
      const selectedPanel = region.locator('[data-component="AdBlueMediaSelectedOffer"]');
      await selectedPanel.waitFor({ state: 'visible', timeout: 5000 });
      check(`[${label}] selected offer panel shows provider title`, lower(await selectedPanel.innerText()).includes(lower(title)));
      const openLink = region.getByRole('link', { name: /^Open Offer:/ });
      const href = (await openLink.getAttribute('href')) ?? '';
      check(`[${label}] selected offer exposes a real http(s) provider link`, /^https?:\/\//.test(href), href);
      check(`[${label}] provider link opens safely in a new tab`, (await openLink.getAttribute('target')) === '_blank' && ((await openLink.getAttribute('rel')) ?? '').includes('noopener'));
      const status = region.locator('[data-component="AdBlueMediaVerification"]');
      check(`[${label}] selecting/opening alone never marks completion`, (await status.getAttribute('data-state')) === 'idle' && (await region.locator('[data-completed="true"]').count()) === 0);
      check(`[${label}] no verification poll starts until an offer is actually opened`, verifyRequests.length === 0, `verifyRequests=${verifyRequests.length}`);
      const beforeOpenText = lower(await dialog.innerText());
      check(`[${label}] no fake success copy shown`, !/verified successfully|item added|delivered!|completed successfully|unlock success/i.test(beforeOpenText), beforeOpenText.slice(0, 180));
    }
  }

  const dialogBox = await dialog.boundingBox();
  const withinViewport =
    dialogBox &&
    dialogBox.x >= -1 &&
    dialogBox.y >= -1 &&
    dialogBox.x + dialogBox.width <= viewport.width + 1 &&
    dialogBox.y + dialogBox.height <= viewport.height + 1;
  check(`[${label}] locker modal fits inside viewport`, withinViewport, JSON.stringify(dialogBox));
  const lockerOverflow = await noHorizontalOverflow(page, label);
  check(`[${label}] no horizontal overflow with locker open`, lockerOverflow.ok, JSON.stringify(lockerOverflow));
  const dialogOverflow = await dialog.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
  check(`[${label}] locker modal height stays within max-height`, dialogOverflow.clientHeight <= viewport.height, JSON.stringify(dialogOverflow));
  await shot('07-locker-selected');
  await dialog.screenshot({ path: path.join(OUT, `${label}-07-locker-dialog.png`) });

  // Third-party isolation: only our origin and the official Roblox image CDN
  // (avatar images allowed by CSP img-src) may be contacted. No offer link is opened.
  const siteHost = new URL(siteUrl).host;
  const allowedImageHost = (host) => host === 'rbxcdn.com' || host.endsWith('.rbxcdn.com');
  const foreignHosts = [...requestHosts].filter((host) => host !== siteHost && !allowedImageHost(host));
  check(`[${label}] no third-party hosts contacted except Roblox avatar CDN`, foreignHosts.length === 0, `hosts=${[...requestHosts].join(', ')}`);
  const foreignScripts = requestedScripts.filter((src) => {
    try {
      return new URL(src).host !== siteHost;
    } catch {
      return false;
    }
  });
  check(`[${label}] no third-party scripts loaded`, foreignScripts.length === 0, foreignScripts.join(', '));
  check(
    `[${label}] no direct adbluemedia/cloudfront/CPABuild scripts`,
    !requestedScripts.some((src) => /cloudfront|adbluemedia|lf9beca|cpabuild|offerclk/i.test(new URL(src).pathname)),
    requestedScripts.join(', '),
  );

  // ── 4. Close via X, focus restoration, reopen starts clean ──────────────
  await dialog.locator('.claim-dialog__close').click();
  await dialog.waitFor({ state: 'detached', timeout: 5000 });
  check(`[${label}] close button dismisses popup`, true);
  check(`[${label}] scroll lock released after close`, (await page.evaluate(() => document.body.style.overflow)) === '');
  check(`[${label}] focus restored to CLAIM trigger`, await primaryAction.evaluate((el) => el === document.activeElement));

  await primaryAction.click();
  await dialog.waitFor({ state: 'visible' });
  check(`[${label}] reopen starts at username stage with empty input`, (await dialog.getAttribute('data-stage')) === 'username' && (await page.locator('#claim-username').inputValue()) === '');

  // Escape from review stage
  await page.locator('#claim-username').fill('Roblox');
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await review.waitFor({ state: 'visible', timeout: 30000 });
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached', timeout: 5000 });
  check(`[${label}] Escape closes confirmation popup`, true);

  // ── 5. Reward card entry point (selected item differs, public account #2) ─
  await page.getByRole('button', { name: 'Claim TITAN ZERO', exact: true }).first().click();
  await dialog.waitFor({ state: 'visible' });
  check(`[${label}] reward card opens popup with its own item`, lower(await dialog.locator('#claim-dialog-title').innerText()).includes('claim titan zero'));
  await page.locator('#claim-username').fill('builderman');
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await review.waitFor({ state: 'visible', timeout: 30000 });
  const cardReviewText = lower(await review.innerText());
  check(`[${label}] card confirmation inherits card item`, cardReviewText.includes('titan zero'));
  check(`[${label}] card confirmation shows builderman profile data`, cardReviewText.includes('builderman') && cardReviewText.includes('roblox user id') && cardReviewText.includes('156'), cardReviewText.slice(0, 220));
  check(`[${label}] card confirmation artwork matches card item`, (await review.getByTestId('claim-selected-item').locator('img').getAttribute('src')) === '/assets/images/titan-zero-320.webp');
  await shot('08-confirmation-card');
  await review.getByRole('button', { name: 'Verify', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.claim-dialog')?.getAttribute('data-stage') === 'locker');
  await waitForLockerSettled(dialog);
  const cardLockerRegion = dialog.locator('[data-component="ContentLockerIntegration"]');
  const cardLockerText = lower(await dialog.locator('.claim-locker-summary').innerText());
  check(`[${label}] card locker keeps card item and username`, cardLockerText.includes('titan zero') && cardLockerText.includes('builderman'));
  const cardShowcase = dialog.locator('[data-component="RewardShowcase"]');
  check(`[${label}] card locker showcase uses the card reward artwork`, (await cardShowcase.locator('img').getAttribute('src')) === '/assets/images/titan-zero-320.webp' && lower(await cardShowcase.innerText()).includes('titan zero'));
  check(`[${label}] card locker showcase tier follows the card tag`, (await cardShowcase.getAttribute('data-tier')) === 'epic', (await cardShowcase.getAttribute('data-tier')) ?? 'missing');
  check(`[${label}] card locker loads real offers`, (await cardLockerRegion.getAttribute('data-state')) === 'ready' && (await cardLockerRegion.locator('[data-component="AdBlueMediaOfferCard"]').count()) > 0);
  // Close via backdrop click in the empty margin left of the dialog.
  await page.mouse.click(3, Math.floor(viewport.height / 2));
  await dialog.waitFor({ state: 'detached', timeout: 5000 });
  check(`[${label}] backdrop press closes locker`, true);

  // ── 6. Item page entry point (public account #3) ───────────────────────
  await page.goto(`${siteUrl}/item/aurora-gragon`, { waitUntil: 'networkidle' });
  check(`[${label}] item page loads artwork and claim button`, (await page.getByRole('heading', { level: 1, name: 'AURORA GRAGON' }).count()) === 1 && (await page.getByRole('button', { name: 'Claim AURORA GRAGON', exact: true }).isVisible()));
  const itemOverflow = await noHorizontalOverflow(page, label);
  check(`[${label}] item page has no horizontal overflow`, itemOverflow.ok, JSON.stringify(itemOverflow));
  await page.getByRole('button', { name: 'Claim AURORA GRAGON', exact: true }).click();
  await dialog.waitFor({ state: 'visible' });
  await page.locator('#claim-username').fill('Roblox');
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await review.waitFor({ state: 'visible', timeout: 30000 });
  const itemReview = lower(await review.innerText());
  check(`[${label}] item page confirmation shows item + real Roblox profile`, itemReview.includes('aurora gragon') && itemReview.includes('roblox') && itemReview.includes('roblox user id') && itemReview.includes('1'), itemReview.slice(0, 220));
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached', timeout: 5000 });

  // ── 7. Private server entry point ───────────────────────────────────────
  await page.goto(`${siteUrl}/servers`, { waitUntil: 'networkidle' });
  check(`[${label}] servers page lists private servers`, (await page.getByRole('heading', { level: 1, name: 'Active Private Servers' }).count()) === 1);
  const join = page.getByRole('button', { name: 'Join Private Server #1', exact: true });
  await join.click();
  await dialog.waitFor({ state: 'visible' });
  await page.locator('#claim-username').fill('Roblox');
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await review.waitFor({ state: 'visible', timeout: 30000 });
  const serverReview = lower(await review.innerText());
  check(`[${label}] server confirmation shows server + real profile`, serverReview.includes('private server #1') && serverReview.includes('server id: 2e9a-4f2b') && serverReview.includes('roblox user id') && serverReview.includes('1'), serverReview.slice(0, 220));
  await review.getByRole('button', { name: 'Verify', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.claim-dialog')?.getAttribute('data-stage') === 'locker');
  await waitForLockerSettled(dialog);
  const serverText = lower(await dialog.innerText());
  check(`[${label}] server locker stage shows Joining + server`, /joining:? private server #1/.test(serverText));
  const serverSummaryFit = await summaryFitsDialog(dialog);
  check(`[${label}] server locker summary chips stay inside the modal`, serverSummaryFit.ok, JSON.stringify(serverSummaryFit));
  check(`[${label}] server locker hosts AdBlueMedia region with real offers`, (await dialog.locator('[data-component="ContentLockerIntegration"]').getAttribute('data-state')) === 'ready' && (await dialog.locator('[data-component="AdBlueMediaOfferCard"]').count()) > 0);
  await shot('09-server-locker');
  await dialog.getByRole('button', { name: 'Change username' }).click();
  check(`[${label}] Change username returns to input with value preserved`, (await dialog.getAttribute('data-stage')) === 'username' && (await page.locator('#claim-username').inputValue()) === 'Roblox');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached', timeout: 5000 });

  check(`[${label}] no uncaught page errors`, pageErrors.length === 0, pageErrors.join(' | '));
  check(`[${label}] no site console errors`, consoleErrors.length === 0, consoleErrors.join(' | '));

  await context.close();
  return {
    viewport: label,
    size: `${viewport.width}x${viewport.height}`,
    checks,
    requestHosts: [...requestHosts],
    requestedScripts: [...new Set(requestedScripts)],
    verifyRequestsDuringQa: verifyRequests.length,
    injectedHudBlockedByCsp: injectedHudBlocked.length,
  };
}

export async function runSiteJourney(siteUrl) {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const startedAt = new Date().toISOString();
  const results = [];
  try {
    for (const viewport of VIEWPORTS) {
      console.log(`Running site journey on ${viewport.name} (${viewport.width}x${viewport.height}) against ${siteUrl}`);
      results.push(await runViewport(browser, siteUrl, viewport));
    }
  } finally {
    await browser.close();
  }

  const allChecks = results.flatMap((r) => r.checks.map((c) => ({ viewport: r.viewport, ...c })));
  const failed = allChecks.filter((c) => !c.ok);
  const report = {
    siteUrl,
    startedAt,
    finishedAt: new Date().toISOString(),
    total: allChecks.length,
    passed: allChecks.length - failed.length,
    failed: failed.length,
    results,
  };
  await writeFile(path.join(OUT, 'results.json'), JSON.stringify(report, null, 2));
  console.log(`Site journey: ${report.passed}/${report.total} checks passed (${failed.length} failed)`);
  for (const result of results) {
    for (const c of result.checks.filter((x) => !x.ok)) console.error(`  ✗ [${result.viewport}] ${c.label} — ${c.details}`);
  }
  if (failed.length > 0) throw new Error(`${failed.length} site journey checks failed`);
  return report;
}
