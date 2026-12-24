/**
 * Browser journey QA for the deployed site (GitHub Actions + Playwright Chromium).
 *
 * Runs the real visitor flow on mobile (390x844) and desktop (1366x900):
 *   landing -> CLAIM -> username popup (validation) -> confirmation showing the
 *   selected item + username -> VERIFY -> AdnMedia Content Locker stage ->
 *   close/Escape/backdrop -> reward card, item page and private-server entry points.
 *
 * It also records every network host contacted and asserts that no third-party
 * scripts/offers are fabricated. Results and screenshots are written under
 * qa-artifacts/site-journey/.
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

async function runViewport(browser, siteUrl, viewport) {
  const label = viewport.name;
  const { checks, check } = createRecorder();
  const consoleErrors = [];
  const injectedHudBlocked = [];
  const pageErrors = [];
  const requestHosts = new Set();
  const requestedScripts = [];

  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: viewport.isMobile,
    hasTouch: viewport.hasTouch,
    deviceScaleFactor: viewport.deviceScaleFactor,
  });
  const page = await context.newPage();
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

  // valid username → confirmation stage showing item + username
  const username = 'QA_Tester_01';
  await input.fill(username);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const review = dialog.getByTestId('claim-review');
  await review.waitFor({ state: 'visible', timeout: 5000 });
  check(`[${label}] confirmation stage shown`, (await dialog.getAttribute('data-stage')) === 'review');
  const reviewText = lower(await review.innerText());
  check(`[${label}] confirmation shows selected item`, reviewText.includes('aurora gragon') && reviewText.includes('selected item'));
  check(`[${label}] confirmation shows username`, reviewText.includes(lower(username)) && reviewText.includes('roblox username'));
  const reviewImage = review.locator('img');
  check(`[${label}] confirmation shows reward artwork`, (await reviewImage.count()) === 1 && (await reviewImage.getAttribute('src')) === '/assets/images/aurora-gragon-320.webp');
  const artworkLoaded = await reviewImage
    .evaluate(async (img) => {
      try {
        await img.decode();
      } catch {
        /* fall through to the naturalWidth check */
      }
      return img.complete && img.naturalWidth > 0;
    })
    .catch(() => false);
  check(`[${label}] reward artwork loaded`, artworkLoaded);
  check(`[${label}] locker not rendered before VERIFY`, (await dialog.locator('[data-component="ContentLockerIntegration"]').count()) === 0);
  await shot('04-confirmation');

  // ── 3. VERIFY → AdnMedia Content Locker stage over the landing ──────────
  await review.getByRole('button', { name: 'Verify', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.claim-dialog')?.getAttribute('data-stage') === 'locker');
  const lockerHeading = await dialog.locator('#claim-dialog-title').innerText();
  check(`[${label}] locker stage heading keeps selected item`, lower(lockerHeading).includes('claiming: aurora gragon'), lockerHeading);
  const lockerText = lower(await dialog.innerText());
  check(`[${label}] locker stage keeps username`, lockerText.includes(lower(username)));
  const region = dialog.locator('[data-component="ContentLockerIntegration"]');
  check(`[${label}] AdnMedia integration region rendered inside locker modal`, (await region.count()) === 1);
  const regionState = await region.getAttribute('data-state');
  check(`[${label}] AdnMedia rendered state reported`, Boolean(regionState), regionState);
  check(`[${label}] AdnMedia locker component mounted`, (await region.locator('[data-component="AdnMediaLocker"]').count()) === 1);
  check(`[${label}] landing remains visible behind locker modal`, await page.locator('main#main-content').isVisible());
  check(`[${label}] h1 still mounted while locker open`, (await page.locator('h1').count()) === 1);

  if (regionState === 'documentation_required') {
    const pendingCopy = lower(await region.innerText());
    check(`[${label}] unconfigured locker shows honest pending copy`, pendingCopy.includes('verification not configured') && pendingCopy.includes('adnmedia not connected'));
    check(`[${label}] no offers or links are fabricated in pending locker`, (await region.locator('a[href], button, form, iframe, script, [data-component="AdnMediaOfferCard"]').count()) === 0);
    check(`[${label}] no completion/success claim shown`, !/Verified successfully|Item added|delivered!|completed successfully/i.test(await dialog.innerText()));
  } else {
    // A future authorized adapter is connected: verify the real offer UI contract.
    const offers = await region.locator('[data-component="AdnMediaOfferCard"]').count();
    check(`[${label}] provider offers rendered when adapter is ready`, offers > 0, `offers=${offers}`);
    if (offers > 4) check(`[${label}] no more than four offers are displayed`, offers <= 4, `offers=${offers}`);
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
  await shot('05-locker');
  await dialog.screenshot({ path: path.join(OUT, `${label}-05-locker-dialog.png`) });

  // Third-party isolation: only the deployed origin may be contacted.
  const siteHost = new URL(siteUrl).host;
  const foreignHosts = [...requestHosts].filter((host) => host !== siteHost);
  check(`[${label}] no third-party hosts contacted`, foreignHosts.length === 0, foreignHosts.join(', '));
  const foreignScripts = requestedScripts.filter((src) => {
    try {
      return new URL(src).host !== siteHost;
    } catch {
      return false;
    }
  });
  check(`[${label}] no third-party scripts loaded`, foreignScripts.length === 0, foreignScripts.join(', '));
  check(
    `[${label}] no adbluemedia/cloudfront/CPABuild scripts`,
    !requestedScripts.some((src) => /cloudfront|adbluemedia|lf9beca|cpabuild|offerclk/i.test(src)),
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
  await page.locator('#claim-username').fill(username);
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await review.waitFor({ state: 'visible' });
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached', timeout: 5000 });
  check(`[${label}] Escape closes confirmation popup`, true);

  // ── 5. Reward card entry point (selected item differs) ──────────────────
  await page.getByRole('button', { name: 'Claim TITAN ZERO', exact: true }).first().click();
  await dialog.waitFor({ state: 'visible' });
  check(`[${label}] reward card opens popup with its own item`, lower(await dialog.locator('#claim-dialog-title').innerText()).includes('claim titan zero'));
  await page.locator('#claim-username').fill('QA_Tester_02');
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await review.waitFor({ state: 'visible' });
  check(`[${label}] confirmation inherits card item`, lower(await review.innerText()).includes('titan zero'));
  check(`[${label}] confirmation artwork matches card item`, (await review.locator('img').getAttribute('src')) === '/assets/images/titan-zero-320.webp');
  await shot('06-confirmation-card');
  await review.getByRole('button', { name: 'Verify', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.claim-dialog')?.getAttribute('data-stage') === 'locker');
  const cardLockerText = lower(await dialog.innerText());
  check(`[${label}] card locker keeps card item and username`, cardLockerText.includes('titan zero') && cardLockerText.includes('qa_tester_02'));
  // Close via backdrop click in the empty margin left of the dialog.
  await page.mouse.click(3, Math.floor(viewport.height / 2));
  await dialog.waitFor({ state: 'detached', timeout: 5000 });
  check(`[${label}] backdrop press closes locker`, true);

  // ── 6. Item page entry point ────────────────────────────────────────────
  await page.goto(`${siteUrl}/item/aurora-gragon`, { waitUntil: 'networkidle' });
  check(`[${label}] item page loads artwork and claim button`, (await page.getByRole('heading', { level: 1, name: 'AURORA GRAGON' }).count()) === 1 && (await page.getByRole('button', { name: 'Claim AURORA GRAGON', exact: true }).isVisible()));
  const itemOverflow = await noHorizontalOverflow(page, label);
  check(`[${label}] item page has no horizontal overflow`, itemOverflow.ok, JSON.stringify(itemOverflow));
  await page.getByRole('button', { name: 'Claim AURORA GRAGON', exact: true }).click();
  await dialog.waitFor({ state: 'visible' });
  await page.locator('#claim-username').fill('QA_Tester_03');
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await review.waitFor({ state: 'visible' });
  const itemReview = lower(await review.innerText());
  check(`[${label}] item page confirmation shows item + username`, itemReview.includes('aurora gragon') && itemReview.includes('qa_tester_03'));
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached', timeout: 5000 });

  // ── 7. Private server entry point ───────────────────────────────────────
  await page.goto(`${siteUrl}/servers`, { waitUntil: 'networkidle' });
  check(`[${label}] servers page lists private servers`, (await page.getByRole('heading', { level: 1, name: 'Active Private Servers' }).count()) === 1);
  const join = page.getByRole('button', { name: 'Join Private Server #1', exact: true });
  await join.click();
  await dialog.waitFor({ state: 'visible' });
  await page.locator('#claim-username').fill('QA_Tester_04');
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await review.waitFor({ state: 'visible' });
  const serverReview = lower(await review.innerText());
  check(`[${label}] server confirmation shows server + username`, serverReview.includes('private server #1') && serverReview.includes('server id: 2e9a-4f2b') && serverReview.includes('qa_tester_04'));
  await review.getByRole('button', { name: 'Verify', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.claim-dialog')?.getAttribute('data-stage') === 'locker');
  check(`[${label}] server locker stage shows Joining + server`, lower(await dialog.innerText()).includes('joining: private server #1'));
  check(`[${label}] server locker hosts AdnMedia region`, (await dialog.locator('[data-component="ContentLockerIntegration"]').count()) === 1);
  await shot('07-server-locker');
  await dialog.getByRole('button', { name: 'Change username' }).click();
  check(`[${label}] Change username returns to input with value preserved`, (await dialog.getAttribute('data-stage')) === 'username' && (await page.locator('#claim-username').inputValue()) === 'QA_Tester_04');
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
