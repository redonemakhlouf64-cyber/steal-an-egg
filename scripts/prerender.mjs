#!/usr/bin/env node
/**
 * Static prerender step.
 *
 * After `vite build` (client) and `vite build --ssr` (server bundle), this
 * script renders every route to its own HTML file in dist/, injects
 * route-specific <head> tags (title, description, canonical, Open Graph,
 * Twitter, JSON-LD), writes 404.html, sitemap.xml and robots.txt.
 *
 * Netlify then serves real, indexable HTML for every route with no redirects.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const ssrEntry = path.join(root, '.ssr', 'entry-server.js');

const siteUrl = (process.env.VITE_SITE_URL || process.env.URL || 'https://steal-an-egg-o9qg.netlify.app')
  .trim()
  .replace(/\/+$/, '');

const HEAD_MARKER = '<!--app-head-->';
const HTML_MARKER = '<!--app-html-->';

function routeToFile(route) {
  if (route === '/') return path.join(distDir, 'index.html');
  // Plain .html files: Netlify's Pretty URLs serves /rewards from rewards.html with HTTP 200,
  // so canonical URLs (without trailing slash) resolve directly with no redirect.
  return path.join(distDir, `${route.replace(/^\/+/, '')}.html`);
}

function escapeXml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function main() {
  const template = await readFile(path.join(distDir, 'index.html'), 'utf8');
  if (!template.includes(HEAD_MARKER) || !template.includes(HTML_MARKER)) {
    throw new Error('dist/index.html is missing the prerender markers. Did the client build run first?');
  }

  const ssr = await import(`${pathToFileURL(ssrEntry).href}?t=${Date.now()}`);
  const routes = ssr.getStaticRoutes();
  if (!Array.isArray(routes) || routes.length === 0) throw new Error('SSR bundle returned no routes');

  const lastmod = new Date().toISOString().slice(0, 10);
  let rendered = 0;

  for (const route of routes) {
    const { html, head } = ssr.render(route, siteUrl);
    const document = template.replace(HEAD_MARKER, () => head).replace(HTML_MARKER, () => html);
    const file = routeToFile(route);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, document, 'utf8');
    rendered += 1;
  }

  // Friendly 404 page: rendered with the same app so markup matches the client fallback.
  const notFound = ssr.render('/this-page-does-not-exist', siteUrl);
  const notFoundDocument = template
    .replace(HEAD_MARKER, () => notFound.head)
    .replace(HTML_MARKER, () => notFound.html);
  await writeFile(path.join(distDir, '404.html'), notFoundDocument, 'utf8');

  // sitemap.xml — indexable routes only (the 404 page is intentionally excluded).
  const sitemapEntries = routes
    .map((route) => {
      const loc = route === '/' ? `${siteUrl}/` : `${siteUrl}${route}`;
      return `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`;
    })
    .join('\n');
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries}\n</urlset>\n`;
  await writeFile(path.join(distDir, 'sitemap.xml'), sitemap, 'utf8');

  const robots = `# ${siteUrl}\nUser-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`;
  await writeFile(path.join(distDir, 'robots.txt'), robots, 'utf8');

  // The server bundle is only needed at build time.
  await rm(path.join(root, '.ssr'), { recursive: true, force: true });

  console.log(`Prerendered ${rendered} routes + 404.html, sitemap.xml (${rendered} URLs), robots.txt for ${siteUrl}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
