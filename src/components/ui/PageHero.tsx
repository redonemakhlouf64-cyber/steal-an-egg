import type { ReactNode } from 'react';
import { Breadcrumbs, type BreadcrumbEntry } from './Breadcrumbs';
import { Icon, type IconName } from './Icon';

interface PageHeroProps {
  breadcrumbs: BreadcrumbEntry[];
  eyebrow?: string;
  eyebrowIcon?: IconName;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}

/** Compact page header used on inner pages (rewards, categories, servers). */
export function PageHero({ breadcrumbs, eyebrow, eyebrowIcon, title, description, children }: PageHeroProps) {
  return (
    <section className="page-hero" aria-labelledby="page-title">
      <div className="container">
        <div className="page-hero__panel">
          <div className="page-hero__content">
            <Breadcrumbs items={breadcrumbs} />
            {eyebrow && (
              <p className="eyebrow">
                {eyebrowIcon && <Icon name={eyebrowIcon} size={15} />}
                {eyebrow}
              </p>
            )}
            <h1 id="page-title">{title}</h1>
            {description && <p className="page-hero__desc">{description}</p>}
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}
