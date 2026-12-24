import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { App } from './App';
import { buildSeo, getSiteUrl, renderHeadTags } from './lib/seo';

export { getStaticRoutes } from './lib/seo';

/** Renders one route to HTML plus its route-specific <head> tags (used by scripts/prerender.mjs). */
export function render(url: string): { html: string; head: string } {
  const html = renderToString(
    <StrictMode>
      <StaticRouter location={url}>
        <App />
      </StaticRouter>
    </StrictMode>,
  );
  const head = renderHeadTags(buildSeo(url, getSiteUrl()), getSiteUrl());
  return { html, head };
}
