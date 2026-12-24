/**
 * Visual QA runner for GitHub Actions (Linux + Playwright Chromium).
 *
 * QA_TARGET=reference  documents the public reference popup flow.
 * QA_TARGET=site       tests the deployed landing-page claim journey (mobile + desktop).
 * QA_TARGET=both       runs both.
 */
import { runReferenceResearch } from './reference-research.mjs';
import { runStealAnEggsResearch } from './stealaneggs-research.mjs';
import { runSiteJourney } from './site-journey.mjs';

const target = process.env.QA_TARGET || 'site';
const siteUrl = (process.env.QA_SITE_URL || 'https://steal-an-egg-o9qg.netlify.app').replace(/\/+$/, '');

async function main() {
  if (target === 'reference' || target === 'both') {
    // Reference capture is research only: a failure there must not block site QA.
    for (const study of [runReferenceResearch, runStealAnEggsResearch]) {
      try {
        await study();
      } catch (error) {
        console.error('reference study failed (continuing):', error);
      }
    }
  }
  if (target === 'site' || target === 'both') {
    await runSiteJourney(siteUrl);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
