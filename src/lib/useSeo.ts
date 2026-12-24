import { useEffect } from 'react';
import { buildAbsoluteUrl, getSiteUrl, SEO_SITE_NAME, type SeoData } from './seo';

function upsertMeta(attribute: 'name' | 'property', key: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  let element = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!element) {
    element = document.createElement('link');
    element.setAttribute('rel', 'canonical');
    document.head.appendChild(element);
  }
  element.setAttribute('href', href);
}

/** Keeps document metadata in sync with the current route on client-side navigation. */
export function useSeo(seo: SeoData): void {
  useEffect(() => {
    const siteUrl = getSiteUrl();
    const canonical = buildAbsoluteUrl(seo.canonicalPath, siteUrl);
    const image = buildAbsoluteUrl(seo.image, siteUrl);

    document.title = seo.title;
    upsertMeta('name', 'description', seo.description);
    upsertMeta('name', 'robots', seo.robots);
    upsertCanonical(canonical);

    upsertMeta('property', 'og:site_name', SEO_SITE_NAME);
    upsertMeta('property', 'og:type', seo.type);
    upsertMeta('property', 'og:title', seo.title);
    upsertMeta('property', 'og:description', seo.description);
    upsertMeta('property', 'og:url', canonical);
    upsertMeta('property', 'og:image', image);
    upsertMeta('property', 'og:image:width', String(seo.imageWidth));
    upsertMeta('property', 'og:image:height', String(seo.imageHeight));
    upsertMeta('property', 'og:image:alt', seo.imageAlt);
    upsertMeta('property', 'og:locale', 'en_US');

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', seo.title);
    upsertMeta('name', 'twitter:description', seo.description);
    upsertMeta('name', 'twitter:image', image);
    upsertMeta('name', 'twitter:image:alt', seo.imageAlt);

    let script = document.getElementById('seo-jsonld') as HTMLScriptElement | null;
    if (seo.jsonLd.length > 0) {
      if (!script) {
        script = document.createElement('script');
        script.type = 'application/ld+json';
        script.id = 'seo-jsonld';
        document.head.appendChild(script);
      }
      script.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': seo.jsonLd }).replace(/</g, '\\u003c');
    } else if (script) {
      script.remove();
    }
  }, [seo]);
}
