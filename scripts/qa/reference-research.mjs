/**
 * Documents the publicly visible popup journey of the reference website:
 * landing page -> Claim Item -> username popup -> progress -> green verification panel.
 * Read-only: it never submits real account data (uses an obvious placeholder name).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const REFERENCE_URL = 'https://lionrblx.blogspot.com/?m=1';
const OUT = path.join('qa-artifacts', 'reference');

const STYLE_SELECTORS = {
  overlay: '#userModal',
  modalBox: '#userModal .modal-box',
  modalTitle: '#userModal h3',
  modalSubtitle: '#userModal p',
  inputWrap: '#userModal .input-style',
  input: '#username',
  actionButton: '#userModal .btn-action',
  loaderModalBox: '#loaderModal .modal-box',
  loaderHeader: '#loaderModal .gen-header-title',
  avatarCircle: '#loaderModal .avatar-circle',
  statusText: '#statusTextDisplay',
  stepsContainer: '#loaderModal .steps-container',
  activeStep: '#loaderModal .step-row.active',
  completedStep: '#loaderModal .step-row.completed',
  progressWrap: '#loaderModal .progress-bar-wrap',
  progressFill: '#fillBar',
  instructionBox: '#cpaInstructionBox',
  instructionHeading: '#cpaInstructionBox > div:first-child',
  instructionBody: '#cpaInstructionBox > div:nth-child(2)',
  lockerButton: '#cpaInstructionBox .btn-locker',
};

async function captureStyles(page) {
  return page.evaluate((selectors) => {
    const pick = (el, props) => {
      if (!el) return null;
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const out = {
        box: {
          width: Math.round(rect.width * 10) / 10,
          height: Math.round(rect.height * 10) / 10,
        },
      };
      for (const prop of props) out[prop] = cs.getPropertyValue(prop);
      return out;
    };
    const visual = [
      'display',
      'position',
      'background',
      'background-color',
      'background-image',
      'color',
      'border',
      'border-radius',
      'padding',
      'margin',
      'box-shadow',
      'font-size',
      'font-weight',
      'text-transform',
      'letter-spacing',
      'gap',
    ];
    const styles = {};
    for (const [name, selector] of Object.entries(selectors)) {
      styles[name] = pick(document.querySelector(selector), visual);
    }
    return styles;
  }, STYLE_SELECTORS);
}

async function captureFlow(browser, label, viewport) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    isMobile: label === 'mobile',
    hasTouch: label === 'mobile',
  });
  const page = await context.newPage();
  await page.goto(REFERENCE_URL, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await page.waitForTimeout(2_500);

  await page.screenshot({ path: path.join(OUT, `${label}-01-landing.png`) });
  await page.screenshot({ path: path.join(OUT, `${label}-01-landing-full.png`), fullPage: true });

  // First reward card "Claim Item" opens the username modal.
  await page.locator('.btn-claim').first().click();
  await page.waitForSelector('#userModal.active', { timeout: 10_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, `${label}-02-username-popup.png`) });
  await page.locator('#userModal .modal-box').screenshot({ path: path.join(OUT, `${label}-02-username-popup-box.png`) });
  const usernameStyles = await captureStyles(page);

  // Obvious placeholder value; never a real account.
  await page.fill('#username', 'CatalogTester_1');
  await page.getByRole('button', { name: /Start Delivery Process/i }).click();
  await page.waitForSelector('#loaderModal.active', { timeout: 10_000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, `${label}-03-progress-popup.png`) });

  // Completed green steps, green instruction box and verify button appear after ~3.5 s.
  await page.waitForTimeout(3_400);
  await page.screenshot({ path: path.join(OUT, `${label}-04-verification-popup.png`) });
  await page.locator('#loaderModal .modal-box').screenshot({ path: path.join(OUT, `${label}-04-verification-popup-box.png`) });
  const verificationStyles = await captureStyles(page);

  const text = await page.evaluate(() => ({
    bodyText: document.body.innerText.slice(0, 1400),
    usernameModalTitle: document.querySelector('#userModal h3')?.textContent,
    loaderTitle: document.querySelector('#loaderModal .gen-header-title')?.textContent,
    instructionHeading: document.querySelector('#cpaInstructionBox > div:first-child')?.textContent,
    instructionBody: document.querySelector('#cpaInstructionBox > div:nth-child(2)')?.textContent,
    lockerButton: document.querySelector('#cpaInstructionBox .btn-locker')?.textContent,
  }));

  await context.close();
  return { viewport, usernameStyles, verificationStyles, text };
}

export async function runReferenceResearch() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    const results = {};
    for (const [label, viewport] of [
      ['mobile', { width: 390, height: 844 }],
      ['desktop', { width: 1366, height: 900 }],
    ]) {
      results[label] = await captureFlow(browser, label, viewport);
      console.log(`Captured reference flow (${label})`);
    }
    await writeFile(path.join(OUT, 'reference-styles.json'), JSON.stringify(results, null, 2));
  } finally {
    await browser.close();
  }
}
