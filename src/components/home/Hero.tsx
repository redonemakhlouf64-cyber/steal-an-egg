import { categories, getCategory, getItemBySlug, items, privateServers } from '../../data/catalog';
import { FEATURED_REWARD_SLUG, SITE } from '../../data/site';
import { Icon } from '../ui/Icon';
import { rewardClaimTarget, useClaimDialog } from '../ui/ClaimDialog';

/**
 * Landing hero: a warm, editorial game-drop panel with the featured reward
 * framed like a collector's artifact. Values for the facts strip and feature
 * caption come from the real catalog and the featured item's real artwork.
 */
export function Hero() {
  const { openClaim } = useClaimDialog();
  const featured = getItemBySlug(FEATURED_REWARD_SLUG) ?? items[0];
  const featuredCategory = getCategory(featured.category);

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="container">
        <div className="hero__card">
          <div className="hero__rail" aria-hidden="true">
            <span>EVENT DROP</span>
            <span>SEASON 2026</span>
            <span>STEAL AN EGG</span>
          </div>

          <div className="hero__content">
            <p className="hero__kicker">
              <span className="hero__kicker-mark" aria-hidden="true" />
              Event Drop · 2026
            </p>
            <h1 className="hero__title" id="hero-title">
              Steal <em className="hero__title-accent">An Egg</em>
            </h1>
            <p className="hero__subtitle">{SITE.tagline}</p>
            <p className="hero__lede">
              Track the event drop, lock onto a reward and unlock it through a verified offer. No passwords — ever.
            </p>

            <ul className="trust-badges" aria-label="Catalog highlights">
              {SITE.trustBadges.map((badge) => (
                <li className="trust-badge" key={badge.label}>
                  <Icon name={badge.icon} size={13} />
                  {badge.label}
                </li>
              ))}
            </ul>

            <div className="hero__actions">
              <button
                type="button"
                className="btn btn--claim hero__claim"
                onClick={() => openClaim(rewardClaimTarget(featured))}
                data-testid="hero-claim"
              >
                <Icon name="gift" size={17} />
                <span>Claim {featured.name}</span>
                <Icon name="arrowRight" size={15} />
              </button>
              <a className="btn btn--ghost hero__browse" href="#reward-catalog">
                Browse {items.length} rewards
                <Icon name="arrowDown" size={15} />
              </a>
            </div>

            <div className="stock-banner">
              <span className="stock-banner__label">
                <Icon name="fire" size={14} />
                {SITE.eventDrop.label}
              </span>
              <span className="stock-banner__count">
                REMAINING: <strong>{SITE.eventDrop.remaining}</strong>
              </span>
            </div>

            <dl className="hero__facts" aria-label="Catalog at a glance">
              <div>
                <dt>Rewards</dt>
                <dd>{items.length}</dd>
              </div>
              <div>
                <dt>Categories</dt>
                <dd>{categories.length}</dd>
              </div>
              <div>
                <dt>Private servers</dt>
                <dd>{privateServers.length}</dd>
              </div>
            </dl>
          </div>

          <div className="hero__visual">
            <div className="hero__visual-glow" aria-hidden="true" />
            <figure className="hero__poster">
              <img
                className="hero__logo"
                src="/assets/logos/steal-an-egg-cover-640.webp"
                srcSet="/assets/logos/steal-an-egg-cover-320.webp 320w, /assets/logos/steal-an-egg-cover-640.webp 640w"
                sizes="(min-width: 980px) 360px, (min-width: 640px) 320px, 250px"
                width={640}
                height={640}
                alt="Steal An Egg game artwork"
                fetchPriority="high"
                decoding="async"
              />
              <figcaption className="hero__feature">
                <span className="hero__feature-art" aria-hidden="true">
                  <img
                    src={`/assets/images/${featured.slug}-320.webp`}
                    alt=""
                    width={320}
                    height={320}
                    decoding="async"
                  />
                </span>
                <span className="hero__feature-copy">
                  <span className="hero__feature-label">Featured drop</span>
                  <strong className="hero__feature-name">{featured.name}</strong>
                  <span className="hero__feature-meta">
                    {featured.tag ?? featuredCategory?.shortLabel}
                    {featuredCategory ? ` · ${featuredCategory.shortLabel}` : ''}
                  </span>
                </span>
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>
  );
}
