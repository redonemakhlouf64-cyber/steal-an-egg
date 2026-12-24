import { Link } from 'react-router-dom';
import { categories, items, privateServers } from '../../data/catalog';
import { SITE } from '../../data/site';
import { Icon } from '../ui/Icon';

/** Hero card: recreation of the reference header with clearer actions and responsive typography. */
export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="container">
        <div className="hero__card">
          <div className="hero__content">
            <img
              className="hero__logo"
              src="/assets/logos/steal-an-egg-cover-640.webp"
              srcSet="/assets/logos/steal-an-egg-cover-320.webp 320w, /assets/logos/steal-an-egg-cover-640.webp 640w"
              sizes="(max-width: 640px) 112px, 168px"
              width={640}
              height={640}
              alt="Steal An Egg game artwork"
              fetchPriority="high"
              decoding="async"
            />
            <h1 className="hero__title" id="hero-title">
              Steal An Egg
            </h1>
            <p className="hero__subtitle">{SITE.tagline}</p>

            <ul className="trust-badges" aria-label="Catalog highlights">
              {SITE.trustBadges.map((badge) => (
                <li className="trust-badge" key={badge.label}>
                  <Icon name={badge.icon} size={15} />
                  {badge.label}
                </li>
              ))}
            </ul>

            <div className="stock-banner">
              <span className="stock-banner__label">
                <Icon name="fire" size={16} />
                {SITE.eventDrop.label}
              </span>
              <span className="stock-banner__count">
                REMAINING: <strong>{SITE.eventDrop.remaining}</strong>
              </span>
            </div>

            <div className="hero__actions">
              <a className="btn btn--primary btn--lg" href="#reward-catalog">
                Browse Rewards
                <Icon name="arrowDown" size={18} />
              </a>
              <Link className="btn btn--ghost btn--lg" to="/servers">
                <Icon name="server" size={18} />
                Private Servers
              </Link>
            </div>

            <dl className="hero__stats" aria-label="Catalog at a glance">
              <div className="hero__stat">
                <dt>Catalogued rewards</dt>
                <dd>{items.length}</dd>
              </div>
              <div className="hero__stat">
                <dt>Categories</dt>
                <dd>{categories.length}</dd>
              </div>
              <div className="hero__stat">
                <dt>Private servers</dt>
                <dd>{privateServers.length}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
