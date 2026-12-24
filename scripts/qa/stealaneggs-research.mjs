/**
 * Read-only browser study of the newer reference page https://stealaneggs.site/STEAL/.
 *
 * It opens the public page in Chromium, clicks the first CLAIM button, records the
 * username popup, the intermediate progress screen and the offer list, and documents
 * which hosts the page contacts. It never clicks offers and never submits real data
 * (only an obvious placeholder username). Findings are written to
 * qa-artifacts/stealaneggs/research.json together with screenshots.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const REFERENCE_URL = 'https://stealaneggs.site/STEAL/';
const OUT = path.join('qa-artifacts', 'stealaneggs');

export async function runStealAnEggsResearch() {
  await mkdir(OUT, { recursive: true });
  const report = {
    url: REFERENCE_URL,
    startedAt: new Date().toISOString(),
    ok: false,
    error: null,
    observed: {},
  };
  let browser;
  try {
    browser = await chromium.launch({ args: ['--no-sandbox'] });
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
    });
    const page = await context.newPage();
    const hosts = new Map();
    const requests = [];
    page.on('request', (request) => {
      try {
        const url = new URL(request.url());
        if (!url.protocol.startsWith('http')) return;
        if (!hosts.has(url.host)) hosts.set(url.host, new Set());
        hosts.get(url.host).add(url.pathname);
        if (url.host === 'stealaneggs.site' || /offerclk|cloudfront|api\.php/i.test(url.host + url.pathname)) {
          requests.push({ host: url.host, pathname: url.pathname, method: request.method(), type: request.resourceType() });
        }
      } catch {
        /* ignore */
      }
    });

    await page.goto(REFERENCE_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(OUT, '01-landing.png') });

    report.observed.title = await page.title();
    report.observed.claimButtons = await page.locator('.roblox-claim-btn').count();
    report.observed.hasFakeTimer = (await page.locator('#gen-timer').count()) > 0;
    report.observed.initialGenTimer = await page.locator('#gen-timer').first().innerText().catch(() => null);

    // Open the real CLAIM popup on the first item.
    await page.locator('.roblox-claim-btn').first().click();
    await page.locator('#gen-modal.open').waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, '02-username-popup.png') });
    report.observed.usernamePopup = {
      title: await page.locator('.gen-label').first().innerText().catch(() => null),
      inputPlaceholder: await page.locator('#gen-username-input').getAttribute('placeholder'),
      hasItemPreview: (await page.locator('#gen-item-preview').count()) > 0,
      startButton: await page.locator('#gen-btn-start').innerText().catch(() => null),
    };

    // Empty submit -> error text.
    await page.locator('#gen-btn-start').click();
    await page.waitForTimeout(250);
    report.observed.emptyUsernameError = await page.locator('#gen-error').innerText().catch(() => null);

    // Placeholder username only (never real data). Do not click any offer.
    await page.locator('#gen-username-input').fill('QA_Visitor_01');
    await page.locator('#gen-btn-start').click();
    await page.waitForTimeout(2200);
    await page.screenshot({ path: path.join(OUT, '03-progress-screen.png') });
    report.observed.progress = {
      screen2Active: await page.locator('#gen-screen-2.active').count(),
      stepTitles: await page.locator('.gen-step-title').allInnerTexts().catch(() => []),
      progressLabel: await page.locator('#gen-progress-label').innerText().catch(() => null),
      callsThirdPartyUserInfo: requests.some((r) => /userinfo/i.test(r.pathname)),
    };

    // Wait for the offer screen.
    await page.waitForTimeout(4500);
    await page.locator('#gen-screen-3.active').waitFor({ state: 'visible', timeout: 8000 }).catch(() => undefined);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(OUT, '04-offers-screen.png') });

    const offers = await page.locator('#offerContainer .offer-card').evaluateAll((cards) =>
      cards.map((card) => {
        const link = card.getAttribute('href') || '';
        let host = '';
        try {
          host = new URL(link).host;
        } catch {
          host = 'invalid';
        }
        return {
          title: card.querySelector('.offer-title')?.textContent?.trim() || '',
          description: card.querySelector('.offer-desc')?.textContent?.trim() || '',
          action: card.querySelector('.offer-action')?.textContent?.trim() || '',
          hrefHost: host,
          iconHost: (() => {
            try {
              return new URL(card.querySelector('img')?.getAttribute('src') || '').host;
            } catch {
              return '';
            }
          })(),
          opensNewTab: card.getAttribute('target') === '_blank',
        };
      }),
    );
    report.observed.offersScreen = {
      screen3Active: await page.locator('#gen-screen-3.active').count(),
      offerCountShown: offers.length,
      offers,
      statusText: await page.locator('#cpaStatusText').innerText().catch(() => null),
      expiryNote: await page.locator('.gen-expire-note').innerText().catch(() => null),
      // No offer was clicked: nothing here claims a real completion.
      clickedAnyOffer: false,
    };
    report.observed.endpointCandidates = requests
      .filter((r) => /api\.php|check2\.php|userinfo/i.test(r.pathname) || /offerclk|cloudfront/i.test(r.host))
      .map((r) => `${r.method} ${r.host}${r.pathname}`)
      .filter((value, index, arr) => arr.indexOf(value) === index);
    report.observed.requestHosts = [...hosts.keys()];

    const api = await fetch(new URL('api.php', REFERENCE_URL), {
      headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 QA research' },
    })
      .then(async (response) => ({ status: response.status, body: await response.json().catch(() => null) }))
      .catch((error) => ({ status: 0, error: String(error) }));

    report.observed.apiPhp = {
      status: api.status,
      contentTypeKeys:
        api.body && Array.isArray(api.body) && api.body.length > 0
          ? Object.keys(api.body[0])
          : Array.isArray(api.body)
            ? []
            : null,
      offerCount: Array.isArray(api.body) ? api.body.length : null,
      offerLinkHosts: Array.isArray(api.body)
        ? [...new Set(api.body.map((offer) => { try { return new URL(offer.url).host; } catch { return 'invalid'; } }))]
        : [],
    };
    report.observed.attributionNote =
      'Contact with check2.php on dtvpp42hfuyb2.cloudfront.net (CPABuild/AdBlueMedia public lead-check endpoint) and jump.offerclk.net offer links identifies the reference locker network. No AdnMedia endpoint was observed.';

    report.ok = true;
  } catch (error) {
    report.error = String(error?.stack || error);
    console.error('stealaneggs reference research failed:', report.error);
  } finally {
    if (browser) await browser.close();
  }
  report.finishedAt = new Date().toISOString();
  await writeFile(path.join(OUT, 'research.json'), JSON.stringify(report, null, 2));
  if (report.ok) {
    console.log(
      `stealaneggs research: offers shown = ${report.observed.offersScreen?.offerCountShown}, hosts = ${report.observed.requestHosts?.length}`,
    );
  }
  return report;
}
