import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { buildSeo } from '../../lib/seo';
import { useSeo } from '../../lib/useSeo';

/** Updates title, meta tags, canonical URL and JSON-LD on every client-side navigation. */
export function SeoManager() {
  const { pathname } = useLocation();
  const seo = useMemo(() => buildSeo(pathname), [pathname]);
  useSeo(seo);
  return null;
}
