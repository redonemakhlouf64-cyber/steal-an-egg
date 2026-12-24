#!/usr/bin/env node
/**
 * Post-build verification for dist/.
 * Checks that every expected route, asset, SEO tag and isolation rule is in place.
 */
import { access, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const catalog = JSON.parse(await readFile(path.join(root, 'src/data/catalog.json'), 'utf8'));

const failures = [];
const checks = [];
function check(condition, label) {
  checks.push({ label, ok: Boolean(condition) });
  if (!condition) failures.push(label);
}

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

const routes = [
  '/',
  '/rewards',
  '/category/pets',
  '/category/trails',
  '/category/eggs',
  '/servers',
  ...catalog.map((item) => `/item/${item.slug}`),
];

function fileForRoute(route) {
  return route === '/' ? path.join(distDir, 'index.html') : path.join(distDir, `${route.slice(1)}.html`);
}

// 1. Every route has a prerendered HTML file with unique, complete head tags.
const titles = new Set();
for (const route of routes) {
  const file = fileForRoute(route);
  check(await exists(file), `route file exists: ${route}`);
  if (!(await exists(file))) continue;
  const html = await readFile(file, 'utf8');
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1] ?? '';
  titles.add(title);
  check(title.length > 5 && !/vite/i.test(title), `title present: ${route}`);
  check(/<meta name="description" content="[^"]{40,}"/.test(html), `meta description: ${route}`);
  check(/<link rel="canonical" href="https?:\/\/[^"]+"/.test(html), `canonical URL: ${route}`);
  check(/<meta property="og:title"/.test(html) && /<meta property="og:image" content="https?:\/\//.test(html), `Open Graph tags: ${route}`);
  check(/<meta name="twitter:card" content="summary_large_image"/.test(html), `Twitter card: ${route}`);
  check(/<script type="application\/ld\+json" id="seo-jsonld">/.test(html), `JSON-LD: ${route}`);
  check(!html.includes('<!--app-head-->') && !html.includes('<!--app-html-->'), `markers replaced: ${route}`);
  check((html.match(/<h1[\s>]/g) ?? []).length === 1, `single h1: ${route}`);
  check(html.includes('<div id="app"><'), `app markup present: ${route}`);
  check(!html.includes('data-component="ContentLockerPlaceholder"'), `legacy locker placeholder removed: ${route}`);
  check(
    !html.includes('data-component="ContentLockerIntegration"'),
    `closed popup leaves ContentLockerIntegration unrendered in static HTML: ${route}`,
  );
  for (const deceptive of ['ROBLOX VERIFICATION', 'TRANSFER HELD', 'VERIFY & CLAIM ITEM', 'Action Required!']) {
    check(!html.includes(deceptive), `no deceptive reference copy "${deceptive}" in ${route}`);
  }
}
check(titles.size === routes.length, `all ${routes.length} route titles unique (${titles.size})`);

// 2. 404 page + sitemap + robots.
const notFoundFile = path.join(distDir, '404.html');
check(await exists(notFoundFile), '404.html exists');
if (await exists(notFoundFile)) {
  const html = await readFile(notFoundFile, 'utf8');
  check(/noindex/.test(html), '404 page is noindex');
  check(html.includes("We couldn&#x27;t find that page") || html.includes("We couldn't find that page"), '404 page renders not-found content');
}
const sitemap = await readFile(path.join(distDir, 'sitemap.xml'), 'utf8');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
check(locs.length === routes.length, `sitemap has ${routes.length} URLs (${locs.length})`);
check(locs.every((loc) => loc.startsWith('https://')), 'sitemap URLs are absolute https');
const robots = await readFile(path.join(distDir, 'robots.txt'), 'utf8');
check(/Sitemap: https:\/\/[^\s]+\/sitemap\.xml/.test(robots), 'robots.txt references sitemap');

// 3. Assets.
const requiredAssets = [
  'site.webmanifest',
  'assets/fonts/outfit-latin-wght.woff2',
  'assets/icons/favicon-32.png',
  'assets/icons/apple-touch-icon.png',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon.svg',
  'assets/logos/steal-an-egg-cover-320.webp',
  'assets/logos/steal-an-egg-cover-640.webp',
];
for (const item of catalog) {
  requiredAssets.push(`assets/images/${item.slug}-320.webp`, `assets/images/${item.slug}-640.webp`);
}
for (const asset of requiredAssets) check(await exists(path.join(distDir, asset)), `asset: ${asset}`);

// 4. Isolation: no third-party locker, no remote fonts, no remote images in built HTML.
const forbidden = [
  'cloudfront.net',
  'check2.php',
  'feed.php',
  'api_key',
  'lf9beca',
  'fptWf',
  'adbluemedia.cloudfront',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'i.ibb.co',
  'static.wikia.nocookie.net',
  'cdn.jsdelivr.net',
  'unpkg.com',
  'cdnjs.cloudflare.com',
  'lionrblx.blogspot.com',
];
const htmlFiles = [notFoundFile, ...routes.map(fileForRoute)];
for (const file of htmlFiles) {
  const html = await readFile(file, 'utf8');
  for (const token of forbidden) {
    check(!html.toLowerCase().includes(token.toLowerCase()), `no forbidden reference "${token}" in ${path.relative(distDir, file)}`);
  }
}
// The only external URLs allowed in built pages are the site origin and schema.org context.
const homeHtml = await readFile(path.join(distDir, 'index.html'), 'utf8');
const externalUrls = [...new Set(homeHtml.match(/https?:\/\/[^\s"'<>]+/g) ?? [])];
const allowedExternal = (url) =>
  url.startsWith('https://steal-an-egg-o9qg.netlify.app') ||
  url.startsWith('https://schema.org') ||
  url.startsWith('http://www.w3.org/');
for (const url of externalUrls) check(allowedExternal(url), `external URL allowed: ${url}`);

// 5. CSS/JS bundle hygiene and size report.
const assetsDir = path.join(distDir, 'assets');
const entries = await readdir(assetsDir, { recursive: true, withFileTypes: true });
let totalBytes = 0;
let jsBytes = 0;
let cssBytes = 0;
let bundleText = '';
for (const entry of entries) {
  if (!entry.isFile()) continue;
  const full = path.join(entry.parentPath ?? entry.path, entry.name);
  const info = await stat(full);
  totalBytes += info.size;
  if (entry.name.endsWith('.js')) jsBytes += info.size;
  if (entry.name.endsWith('.css')) cssBytes += info.size;
  if (entry.name.endsWith('.js') || entry.name.endsWith('.css') || entry.name.endsWith('.html')) {
    bundleText += await readFile(full, 'utf8');
  }
}
check(jsBytes > 0 && cssBytes > 0, 'JS and CSS bundles emitted');
check(bundleText.includes('ContentLockerIntegration'), 'built bundle contains the isolated ContentLockerIntegration');
check(!/cloudfront\.net|check2\.php|feed\.php|lf9beca|fptWf/i.test(bundleText), 'no direct third-party locker endpoints in JS/CSS bundles');
check(!/https?:\/\/[^"'\s]*adbluemedia/i.test(bundleText), 'no external adbluemedia URLs in JS/CSS bundles');
check(!/ADBLUEMEDIA_API_KEY\s*[:=]\s*["'][^"']+["']/i.test(bundleText), 'no literal AdBlueMedia API key in JS/CSS bundles');
check(!bundleText.includes('blogspot.com'), 'no reference-domain URL in JS/CSS/HTML bundles');
check(bundleText.includes('/api/adbluemedia/offers') && bundleText.includes('/api/adbluemedia/verify'), 'bundle uses same-origin AdBlueMedia functions');
for (const deceptive of ['ROBLOX VERIFICATION', 'TRANSFER HELD', 'VERIFY & CLAIM ITEM', 'Action Required!']) {
  check(!bundleText.includes(deceptive), `no deceptive reference copy "${deceptive}" in built bundles`);
}
const manifest = JSON.parse(await readFile(path.join(publicOrDist('site.webmanifest')), 'utf8'));
check(manifest.icons?.length >= 2 && manifest.start_url === '/', 'web manifest valid');

const failed = checks.filter((entry) => !entry.ok);
console.log(`dist/ verification: ${checks.length - failed.length}/${checks.length} checks passed`);
console.log(`Bundle sizes: JS ${(jsBytes / 1024).toFixed(1)} KB, CSS ${(cssBytes / 1024).toFixed(1)} KB, dist assets ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
if (failed.length > 0) {
  console.error('\nFailed checks:');
  for (const entry of failed) console.error(`  ✗ ${entry.label}`);
  process.exitCode = 1;
} else {
  console.log('All checks passed.');
}

function publicOrDist(name) {
  return path.join(distDir, name);
}
