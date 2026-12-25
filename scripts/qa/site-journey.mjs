/**
 * Browser journey QA for the deployed site (GitHub Actions + Playwright Chromium).
 *
 * Runs the real visitor flow on mobile (360x800, 390x844, 430x932) and
 * desktop (1366x900):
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
  { name: 'mobile-360', width: 360, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: 'mobile-390', width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: 'mobile-430', width: 430, height: 932, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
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

async function lockerLayoutReport(dialog, viewport) {
  return dialog.evaluate((el, vp) => {
    const box = el.getBoundingClientRect();
    const profile = el.querySelector('.locker-identity__profile');
    const reward = el.querySelector('.locker-identity__reward');
    const instruction = el.querySelector('.locker-instruction');
    const cards = [...el.querySelectorAll('[data-component="AdBlueMediaOfferCard"]')];
    const timer = el.querySelector('[data-component="AdBlueMediaVerification"]');
    const footer = el.querySelector('.locker-footer');
    const rect = (node) => (node ? node.getBoundingClientRect() : null);
    const within = (r) =>
      Boolean(r) &&
      r.left >= box.left - 1 &&
      r.right <= box.right + 1 &&
      r.top >= box.top - 1 &&
      r.bottom <= box.bottom + 1 &&
      r.left >= -1 &&
      r.right <= vp.width + 1 &&
      r.top >= -1 &&
      r.bottom <= vp.height + 1;
    const profileBox = rect(profile);
    const rewardBox = rect(reward);
    const instructionBox = rect(instruction);
    const timerBox = rect(timer);
    const footerBox = rect(footer);
    const cardBoxes = cards.map(rect);
    const sideBySide =
      Boolean(profileBox) &&
      Boolean(rewardBox) &&
      profileBox.right <= rewardBox.left + 1 &&
      Math.abs(profileBox.top + profileBox.height / 2 - (rewardBox.top + rewardBox.height / 2)) < 14;
    const cardHeights = cardBoxes.map((r) => Math.round(r.height * 10) / 10);
    const lastCardBottom = cardBoxes.length > 0 ? cardBoxes[cardBoxes.length - 1].bottom : null;
    const contentBottom = footerBox ? footerBox.bottom : timerBox ? timerBox.bottom : box.bottom;
    return {
      box: {
        x: Math.round(box.x * 10) / 10,
        y: Math.round(box.y * 10) / 10,
        width: Math.round(box.width * 10) / 10,
        height: Math.round(box.height * 10) / 10,
        right: Math.round(box.right * 10) / 10,
        bottom: Math.round(box.bottom * 10) / 10,
      },
      sideBySide,
      instructionInside: within(instructionBox),
      instructionText: (instruction?.textContent ?? '').trim(),
      cardCount: cards.length,
      cardHeights,
      maxCardHeight: cardHeights.length > 0 ? Math.max(...cardHeights) : 0,
      cardsInside: cardBoxes.length > 0 && cardBoxes.every(within),
      timerInside: within(timerBox),
      timerBelowCards:
        Boolean(timerBox) &&
        lastCardBottom !== null &&
        timerBox.top >= lastCardBottom - 1 &&
        timerBox.top - lastCardBottom <= 18,
      timerHasSvg: Boolean(timer?.querySelector('svg')),
      timerText: (timer?.textContent ?? '').trim(),
      footerInside: within(footerBox),
      fitsViewport:
        box.left >= -1 && box.top >= -1 && box.right <= vp.width + 1 && box.bottom <= vp.height + 1,
      contentWithinViewport: contentBottom <= vp.height + 1,
      popupSmallerThanViewport:
        box.width < vp.width && box.height <= vp.height * 0.851 && box.height < vp.height - 20,
      popupWidthWithinTarget: Math.abs(box.width - Math.min(370, vp.width - 20)) <= 2,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      scrollNeeded: el.scrollHeight > el.clientHeight + 1,
    };
  }, viewport);
}

async function lockerArtworkReport(dialog) {
  return dialog.evaluate((el) => {
    const rect = (node) => (node ? node.getBoundingClientRect() : null);
    const identity = el.querySelector('[data-component="LockerIdentityRow"]');
    const thread = el.querySelector('[data-component="RewardTransferThread"]');
    const threadBase = thread?.querySelector('.locker-thread__base');
    const pulse = thread?.querySelector('.locker-thread__pulse');
    const avatar = identity?.querySelector('.locker-identity__avatar');
    const avatarImg = avatar?.querySelector('img');
    const art = identity?.querySelector('.locker-identity__art');
    const artImg = art?.querySelector('img');
    const artFloat = identity?.querySelector('.locker-identity__art-float');
    const profileCopy = identity?.querySelector('.locker-identity__profile .locker-identity__copy');
    const rewardCopy = identity?.querySelector('.locker-identity__reward .locker-identity__copy');
    const cards = [...el.querySelectorAll('[data-component="AdBlueMediaOfferCard"]')];

    const iconReports = cards.map((card) => {
      const img = card.querySelector('.adn-offer__icon');
      const fallback = card.querySelector('.adn-offer__media-fallback svg');
      const media = card.querySelector('.adn-offer__media');
      const mediaBox = rect(media);
      const cardBox = rect(card);
      const src = img?.getAttribute('src') ?? '';
      return {
        hasImg: Boolean(img),
        loaded: img ? img.complete && img.naturalWidth > 0 : false,
        fallback: Boolean(fallback),
        proxySrc: /^\/api\/adbluemedia\/icon\?t=[A-Za-z0-9_.-]+$/.test(src),
        lazy: img?.getAttribute('loading') === 'lazy',
        dimensions: img ? `${img.getAttribute('width')}x${img.getAttribute('height')}` : null,
        prominentLeft:
          Boolean(mediaBox && cardBox) &&
          mediaBox.left - cardBox.left <= 14 &&
          mediaBox.width >= 34 &&
          mediaBox.width <= 38 &&
          mediaBox.height >= 34 &&
          mediaBox.height <= 38,
        visuallyFirst: Boolean(media && card.firstElementChild === media),
      };
    });

    const colorStyles = cards.map((card) => {
      const cs = getComputedStyle(card);
      const title = card.querySelector('.adn-offer__title');
      const desc = card.querySelector('.adn-offer__description');
      return {
        backgroundImage: cs.backgroundImage,
        borderColor: cs.borderColor,
        titleColor: title ? getComputedStyle(title).color : '',
        descColor: desc ? getComputedStyle(desc).color : '',
      };
    });
    const rgbTuples = (text) => [...text.matchAll(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3])]);
    const toLum = ([r, g, b]) => {
      const f = (v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const contrast = (a, b) => {
      const la = toLum(a);
      const lb = toLum(b);
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    };
    const linearLayer = (colorStyles[0]?.backgroundImage ?? '').split('linear-gradient(')[1] ?? '';
    const gradientColors = rgbTuples(linearLayer);
    const greenDominant =
      gradientColors.length >= 2 && gradientColors.every(([r, g, b]) => g > r && g > b && g < 150);
    const lightestBg = gradientColors.reduce((best, item) => (toLum(item) > toLum(best) ? item : best), [0, 0, 0]);
    const titleRgb = rgbTuples(colorStyles[0]?.titleColor ?? '')[0] ?? [0, 0, 0];
    const descRgb = rgbTuples(colorStyles[0]?.descColor ?? '')[0] ?? [0, 0, 0];
    const titleContrast = gradientColors.length ? contrast(titleRgb, lightestBg) : 0;
    const descContrast = gradientColors.length ? contrast(descRgb, lightestBg) : 0;
    const sameTheme =
      colorStyles.length > 0 &&
      colorStyles.every(
        (style) =>
          style.backgroundImage === colorStyles[0].backgroundImage &&
          style.borderColor === colorStyles[0].borderColor &&
          style.titleColor === colorStyles[0].titleColor &&
          style.descColor === colorStyles[0].descColor,
      );
    const greenBorder = (() => {
      const border = rgbTuples(colorStyles[0]?.borderColor ?? '')[0];
      return Boolean(border && border[1] > border[0] && border[1] > border[2]);
    })();

    const threadBox = rect(thread);
    const avatarBox = rect(avatar);
    const artBox = rect(art);
    const profileCopyBox = rect(profileCopy);
    const rewardCopyBox = rect(rewardCopy);
    const pulseStyle = pulse ? getComputedStyle(pulse) : null;
    const artImgStyle = artImg ? getComputedStyle(artImg) : null;
    const artFloatStyle = artFloat ? getComputedStyle(artFloat) : null;
    const avatarImgStyle = avatarImg ? getComputedStyle(avatarImg) : null;
    return {
      iconReports,
      allOfferArtworkDisplayed:
        iconReports.length > 0 &&
        iconReports.every((item) =>
          (item.hasImg && item.loaded && item.proxySrc && item.lazy && item.dimensions === '36x36' && item.prominentLeft && item.visuallyFirst) ||
          (!item.hasImg && item.fallback && item.prominentLeft && item.visuallyFirst),
        ),
      providerArtworkCount: iconReports.filter((item) => item.hasImg && item.loaded && item.proxySrc).length,
      fallbackArtworkCount: iconReports.filter((item) => item.fallback).length,
      unifiedGreenTheme: sameTheme && greenDominant && greenBorder && titleContrast >= 7 && descContrast >= 4.5,
      themeColors: colorStyles[0] ?? null,
      cardColorStyles: colorStyles,
      titleContrast: Math.round(titleContrast * 100) / 100,
      descContrast: Math.round(descContrast * 100) / 100,
      greenDominant,
      greenBorder,
      thread: {
        present: Boolean(thread && threadBase && pulse),
        box: threadBox
          ? {
              left: Math.round(threadBox.left * 10) / 10,
              right: Math.round(threadBox.right * 10) / 10,
              top: Math.round(threadBox.top * 10) / 10,
              bottom: Math.round(threadBox.bottom * 10) / 10,
              width: Math.round(threadBox.width * 10) / 10,
            }
          : null,
        avatarBox: avatarBox
          ? { center: Math.round((avatarBox.left + avatarBox.width / 2) * 10) / 10, top: Math.round(avatarBox.top * 10) / 10 }
          : null,
        artBox: artBox
          ? { center: Math.round((artBox.left + artBox.width / 2) * 10) / 10, top: Math.round(artBox.top * 10) / 10 }
          : null,
        spansRewardToAvatar:
          Boolean(threadBox && avatarBox && artBox) &&
          Math.abs(threadBox.left - (avatarBox.left + avatarBox.width / 2)) <= 3 &&
          Math.abs(threadBox.right - (artBox.left + artBox.width / 2)) <= 3 &&
          threadBox.width >= 100,
        doesNotOverlapContent:
          Boolean(threadBox && avatarBox && artBox && profileCopyBox && rewardCopyBox) &&
          threadBox.bottom <= Math.min(avatarBox.top, artBox.top, profileCopyBox.top, rewardCopyBox.top) + 1.5,
        baseVisible: Boolean(threadBase && getComputedStyle(threadBase).opacity !== '0' && getComputedStyle(threadBase).stroke !== 'none'),
        basePath: threadBase?.getAttribute('d') ?? '',
        pulseAnimation: pulseStyle?.animationName ?? '',
        pulseDashOffset: pulseStyle?.strokeDashoffset ?? '',
      },
      stationary: {
        artImgAnimation: artImgStyle?.animationName ?? '',
        artImgTransform: artImgStyle?.transform ?? '',
        artFloatAnimation: artFloatStyle?.animationName ?? '',
        avatarImgAnimation: avatarImgStyle?.animationName ?? '',
        avatarImgTransform: avatarImgStyle?.transform ?? '',
      },
    };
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

  // ── 3. VERIFY → compact single-screen Content Locker stage ──────────────
  await review.getByRole('button', { name: 'Verify', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.claim-dialog')?.getAttribute('data-stage') === 'locker');
  const lockerTitle = (await dialog.locator('#claim-dialog-title').innerText()).trim();
  check(`[${label}] locker stage has accessible claim title`, lower(lockerTitle) === 'claim aurora gragon', lockerTitle);
  const identity = dialog.locator('[data-component="LockerIdentityRow"]');
  check(`[${label}] compact identity row visible at top`, await identity.isVisible());
  const profileName = (await identity.locator('.locker-identity__profile .locker-identity__name').innerText()).trim();
  const profileMeta = (await identity.locator('.locker-identity__profile .locker-identity__meta').innerText()).trim();
  check(`[${label}] top-left shows real Roblox username`, lower(profileName) === 'roblox' && lower(profileMeta) === 'roblox', `${profileMeta}/${profileName}`);
  const lockerAvatar = identity.locator('.locker-identity__profile img');
  const lockerAvatarSrc = (await lockerAvatar.getAttribute('src')) ?? '';
  check(`[${label}] top-left shows real Roblox avatar`, /^https:\/\/[^/]+\.rbxcdn\.com\//.test(lockerAvatarSrc), lockerAvatarSrc);
  check(`[${label}] locker Roblox avatar loaded`, await imageLoaded(lockerAvatar));
  const rewardName = (await identity.locator('.locker-identity__reward .locker-identity__name').innerText()).trim();
  check(`[${label}] top-right shows the selected reward name`, lower(rewardName).includes('aurora gragon'), rewardName);
  const lockerRewardImg = identity.locator('.locker-identity__reward .locker-identity__art img');
  const lockerRewardSrc = (await lockerRewardImg.getAttribute('src')) ?? '';
  check(`[${label}] top-right uses actual selected reward artwork`, lockerRewardSrc === '/assets/images/aurora-gragon-320.webp', lockerRewardSrc);
  check(`[${label}] locker reward artwork loaded`, await imageLoaded(lockerRewardImg));
  const instructionText = (await dialog.locator('.locker-instruction').innerText()).trim();
  check(
    `[${label}] exact unlock sentence under the top row`,
    instructionText === 'Complete one offer below to unlock your selected reward.',
    instructionText,
  );
  const removedLegacy = await dialog.evaluate((el) => ({
    showcase: el.querySelectorAll('[data-component="RewardShowcase"]').length,
    progress: el.querySelectorAll('[data-component="LockerProgress"]').length,
    summary: el.querySelectorAll('.claim-locker-summary').length,
    selectedPanel: el.querySelectorAll('[data-component="AdBlueMediaSelectedOffer"]').length,
    unlockHeading: [...el.querySelectorAll('h2')].filter((h) => /unlock your reward/i.test(h.textContent ?? '')).length,
  }));
  check(
    `[${label}] old heading, progress, showcase, summary and selected panel removed`,
    Object.values(removedLegacy).every((value) => value === 0),
    JSON.stringify(removedLegacy),
  );
  check(`[${label}] landing remains visible behind locker modal`, await page.locator('main#main-content').isVisible());
  check(`[${label}] h1 still mounted while locker open`, (await page.locator('h1').count()) === 1);

  const region = dialog.locator('[data-component="ContentLockerIntegration"]');
  check(`[${label}] AdBlueMedia integration region rendered inside locker modal`, (await region.count()) === 1);
  check(`[${label}] AdBlueMedia provider identified`, (await region.getAttribute('data-provider')) === 'adbluemedia');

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
      // Park the pointer away from the rows so hover styling cannot skew the
      // unified-theme comparison or the capture.
      await page.mouse.move(2, 2);
      // Wait for real provider artwork to load (or fail over to the built-in icon).
      await page.waitForFunction(
        () => {
          const cards = [...document.querySelectorAll('.claim-dialog [data-component="AdBlueMediaOfferCard"]')];
          return (
            cards.length > 0 &&
            cards.every((card) => {
              const img = card.querySelector('.adn-offer__icon');
              if (img) return img.complete && img.naturalWidth > 0;
              return Boolean(card.querySelector('.adn-offer__media-fallback svg'));
            })
          );
        },
        null,
        { timeout: 15000 },
      ).catch(() => undefined);
      const artwork = await lockerArtworkReport(dialog);
      check(
        `[${label}] every offer row shows provider app artwork on the left or a clean ready fallback`,
        artwork.allOfferArtworkDisplayed,
        JSON.stringify({ provider: artwork.providerArtworkCount, fallback: artwork.fallbackArtworkCount, icons: artwork.iconReports }),
      );
      check(
        `[${label}] actual provider app icons are loaded through the same-origin proxy`,
        artwork.providerArtworkCount === offerCount,
        JSON.stringify({ provider: artwork.providerArtworkCount, expected: offerCount }),
      );
      check(
        `[${label}] all offer rows share one unified green theme with readable text`,
        artwork.unifiedGreenTheme,
        JSON.stringify({ colors: artwork.themeColors, cards: artwork.cardColorStyles, titleContrast: artwork.titleContrast, descContrast: artwork.descContrast, greenDominant: artwork.greenDominant, greenBorder: artwork.greenBorder }),
      );
      check(
        `[${label}] glowing reward-to-avatar thread spans from reward artwork to user avatar without overlapping content`,
        artwork.thread.present &&
          artwork.thread.spansRewardToAvatar &&
          artwork.thread.doesNotOverlapContent &&
          artwork.thread.baseVisible &&
          artwork.thread.basePath === 'M 300 10 C 232 1, 68 1, 0 10',
        JSON.stringify(artwork.thread),
      );
      const pulseOffsetA = artwork.thread.pulseDashOffset;
      await page.waitForTimeout(260);
      const pulseOffsetB = await dialog.locator('.locker-thread__pulse').evaluate((el) => getComputedStyle(el).strokeDashoffset);
      check(
        `[${label}] thread light pulse animates along the path while reward and avatar stay stationary`,
        artwork.thread.pulseAnimation.includes('locker-thread-travel') &&
          pulseOffsetA !== pulseOffsetB &&
          artwork.stationary.artImgAnimation === 'none' &&
          artwork.stationary.artImgTransform === 'none' &&
          artwork.stationary.artFloatAnimation === 'none' &&
          artwork.stationary.avatarImgAnimation === 'none' &&
          artwork.stationary.avatarImgTransform === 'none',
        JSON.stringify({ pulseAnimation: artwork.thread.pulseAnimation, pulseOffsetA, pulseOffsetB, stationary: artwork.stationary }),
      );
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const reducedMotion = await dialog.evaluate((el) => {
        const pulse = el.querySelector('.locker-thread__pulse');
        const artImg = el.querySelector('.locker-identity__art img');
        return {
          pulseAnimation: pulse ? getComputedStyle(pulse).animationName : null,
          pulseOpacity: pulse ? getComputedStyle(pulse).opacity : null,
          artAnimation: artImg ? getComputedStyle(artImg).animationName : null,
        };
      });
      check(
        `[${label}] prefers-reduced-motion disables the moving pulse and artwork motion`,
        reducedMotion.pulseAnimation === 'none' &&
          reducedMotion.pulseOpacity === '0' &&
          reducedMotion.artAnimation === 'none',
        JSON.stringify(reducedMotion),
      );
      await page.emulateMedia({ reducedMotion: 'no-preference' });

      const layout = await lockerLayoutReport(dialog, { width: viewport.width, height: viewport.height });
      check(`[${label}] profile left and selected reward right sit side by side`, layout.sideBySide, JSON.stringify(layout));
      check(`[${label}] unlock sentence stays inside the popup`, layout.instructionInside, JSON.stringify(layout));
      check(`[${label}] all ${offerCount} real offers are visible simultaneously inside the popup`, layout.cardsInside, JSON.stringify(layout));
      check(`[${label}] offer rows are compact (~2cm, <=84px tall)`, layout.maxCardHeight > 0 && layout.maxCardHeight <= 84, `heights=${layout.cardHeights.join(',')} max=${layout.maxCardHeight}`);
      check(
        `[${label}] verification timer is directly below the offers`,
        layout.timerBelowCards && layout.timerInside && layout.timerHasSvg,
        JSON.stringify({ timerBelow: layout.timerBelowCards, timerInside: layout.timerInside, svg: layout.timerHasSvg, timer: layout.timerText }),
      );
      check(`[${label}] real idle timer copy is shown`, /awaiting offer/i.test(layout.timerText) && /checks every 15s/i.test(layout.timerText), layout.timerText);
      check(`[${label}] compact locker requires no internal scrolling`, !layout.scrollNeeded, JSON.stringify({ scrollHeight: layout.scrollHeight, clientHeight: layout.clientHeight }));
      check(`[${label}] compact locker fits one mobile viewport with the landing visible`, layout.fitsViewport && layout.contentWithinViewport && layout.footerInside, JSON.stringify(layout));
      check(`[${label}] popup does not cover the entire phone screen (<=85dvh, narrower than viewport)`, layout.popupSmallerThanViewport, JSON.stringify(layout.box));
      check(`[${label}] popup width is ~340–370px`, layout.popupWidthWithinTarget, JSON.stringify(layout.box));
      await page.waitForTimeout(150);
      await shot('06-locker-offers');

      await firstCard.getByRole('button', { name: /^Select Offer:/ }).click();
      check(`[${label}] selecting an offer highlights the same row`, (await firstCard.getAttribute('data-selected')) === 'true' && ((await firstCard.getAttribute('class')) ?? '').includes('is-selected'));
      check(`[${label}] selected row shows a compact selection indicator`, (await firstCard.locator('.adn-offer__selected-mark').count()) === 1);
      check(`[${label}] no separate selected-offer summary panel is added`, (await region.locator('[data-component="AdBlueMediaSelectedOffer"]').count()) === 0);
      const openLink = firstCard.getByRole('link', { name: /^Open Offer:/ });
      check(`[${label}] selected row exposes the real provider link inline`, (await openLink.count()) === 1, `count=${await openLink.count()}`);
      const href = (await openLink.getAttribute('href')) ?? '';
      check(`[${label}] selected offer exposes a real http(s) provider link`, /^https?:\/\//.test(href), href);
      check(`[${label}] provider link opens safely in a new tab`, (await openLink.getAttribute('target')) === '_blank' && ((await openLink.getAttribute('rel')) ?? '').includes('noopener'));
      const status = region.locator('[data-component="AdBlueMediaVerification"]');
      check(`[${label}] selecting/opening alone never marks completion`, (await status.getAttribute('data-state')) === 'idle' && (await region.locator('[data-completed="true"]').count()) === 0);
      check(`[${label}] no verification poll starts until an offer is actually opened`, verifyRequests.length === 0, `verifyRequests=${verifyRequests.length}`);
      const beforeOpenText = lower(await dialog.innerText());
      check(`[${label}] no fake success copy shown`, !/verified successfully|item added|delivered!|completed successfully|unlock success/i.test(beforeOpenText), beforeOpenText.slice(0, 180));
      const selectedLayout = await lockerLayoutReport(dialog, { width: viewport.width, height: viewport.height });
      check(
        `[${label}] selection state keeps all offers and timer inside one viewport`,
        selectedLayout.cardsInside && selectedLayout.timerBelowCards && !selectedLayout.scrollNeeded && selectedLayout.fitsViewport && selectedLayout.popupSmallerThanViewport,
        JSON.stringify(selectedLayout),
      );
      await shot('07-locker-selected');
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
  check(
    `[${label}] locker modal content fits without vertical scroll`,
    dialogOverflow.scrollHeight <= dialogOverflow.clientHeight + 1 && dialogOverflow.clientHeight <= Math.ceil(viewport.height * 0.851),
    JSON.stringify({ dialogOverflow, viewportHeight: viewport.height }),
  );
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
  const cardIdentity = dialog.locator('[data-component="LockerIdentityRow"]');
  const cardIdentityUser = (await cardIdentity.locator('.locker-identity__profile .locker-identity__name').innerText()).trim();
  const cardIdentityName = (await cardIdentity.locator('.locker-identity__reward .locker-identity__name').innerText()).trim();
  check(`[${label}] card locker keeps card item and username in the compact top row`, lower(cardIdentityUser) === 'builderman' && lower(cardIdentityName).includes('titan zero'), `${cardIdentityUser}/${cardIdentityName}`);
  const cardRewardImg = cardIdentity.locator('.locker-identity__reward .locker-identity__art img');
  check(`[${label}] card locker uses the card reward artwork`, (await cardRewardImg.getAttribute('src')) === '/assets/images/titan-zero-320.webp' && (await imageLoaded(cardRewardImg)));
  const cardAvatarSrc = (await cardIdentity.locator('.locker-identity__profile img').getAttribute('src')) ?? '';
  check(`[${label}] card locker keeps the real Roblox avatar`, /^https:\/\/[^/]+\.rbxcdn\.com\//.test(cardAvatarSrc), cardAvatarSrc);
  check(
    `[${label}] card locker shows the exact unlock sentence`,
    (await dialog.locator('.locker-instruction').innerText()).trim() === 'Complete one offer below to unlock your selected reward.',
  );
  check(`[${label}] card locker loads real offers`, (await cardLockerRegion.getAttribute('data-state')) === 'ready' && (await cardLockerRegion.locator('[data-component="AdBlueMediaOfferCard"]').count()) > 0);
  const cardLayout = await lockerLayoutReport(dialog, { width: viewport.width, height: viewport.height });
  check(
    `[${label}] card locker stays compact in one viewport with no scrolling`,
    cardLayout.sideBySide && cardLayout.cardsInside && cardLayout.timerBelowCards && !cardLayout.scrollNeeded && cardLayout.fitsViewport && cardLayout.popupSmallerThanViewport,
    JSON.stringify(cardLayout),
  );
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
  const serverIdentity = dialog.locator('[data-component="LockerIdentityRow"]');
  const serverIdentityUser = (await serverIdentity.locator('.locker-identity__profile .locker-identity__name').innerText()).trim();
  const serverIdentityName = (await serverIdentity.locator('.locker-identity__reward .locker-identity__name').innerText()).trim();
  check(`[${label}] server locker top row keeps Roblox profile and private server`, lower(serverIdentityUser) === 'roblox' && lower(serverIdentityName).includes('private server #1'), `${serverIdentityUser}/${serverIdentityName}`);
  check(`[${label}] server locker uses the server fallback icon, not fake artwork`, (await serverIdentity.locator('.locker-identity__reward .locker-identity__art img').count()) === 0 && (await serverIdentity.locator('.locker-identity__reward .locker-identity__art-fallback svg').count()) === 1);
  check(
    `[${label}] server locker shows the exact private-server sentence`,
    (await dialog.locator('.locker-instruction').innerText()).trim() === 'Complete one offer below to unlock your selected private server.',
  );
  const serverRegion = dialog.locator('[data-component="ContentLockerIntegration"]');
  check(`[${label}] server locker hosts AdBlueMedia region with real offers`, (await serverRegion.getAttribute('data-state')) === 'ready' && (await serverRegion.locator('[data-component="AdBlueMediaOfferCard"]').count()) > 0);
  const serverLayout = await lockerLayoutReport(dialog, { width: viewport.width, height: viewport.height });
  check(
    `[${label}] server locker stays compact in one viewport with no scrolling`,
    serverLayout.sideBySide && serverLayout.cardsInside && serverLayout.timerBelowCards && !serverLayout.scrollNeeded && serverLayout.fitsViewport && serverLayout.popupSmallerThanViewport,
    JSON.stringify(serverLayout),
  );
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
