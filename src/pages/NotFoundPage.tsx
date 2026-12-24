import { Link } from 'react-router-dom';
import { categories } from '../data/catalog';
import { Icon } from '../components/ui/Icon';

/**
 * Generic 404 view. It is rendered both by the /404 prerender (404.html, which
 * Netlify serves for unknown URLs) and by in-app lookups of unknown items or
 * categories, so the markup stays identical and hydration remains clean.
 */
export function NotFoundPage() {
  return (
    <section className="not-found" aria-labelledby="not-found-title">
      <div className="container">
        <div className="not-found__card">
          <p className="not-found__code" aria-hidden="true">
            404
          </p>
          <span className="empty-state__icon" aria-hidden="true">
            <Icon name="alert" size={26} />
          </span>
          <h1 id="not-found-title">We couldn&apos;t find that page</h1>
          <p>
            The page or reward you&apos;re looking for isn&apos;t here. It may have been renamed, or the link might be
            mistyped. Try the reward catalog instead.
          </p>
          <div className="empty-state__actions">
            <Link to="/rewards" className="btn btn--primary">
              Browse all rewards
              <Icon name="arrowRight" size={17} />
            </Link>
            <Link to="/" className="btn btn--ghost">
              <Icon name="home" size={17} />
              Back to home
            </Link>
          </div>
          <nav className="not-found__links" aria-label="Popular categories">
            {categories.map((category) => (
              <Link key={category.id} to={`/category/${category.id}`} className="chip">
                <Icon name={category.icon} size={14} />
                {category.shortLabel}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </section>
  );
}
