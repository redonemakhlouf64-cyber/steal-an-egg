import { getItemBySlug, items } from '../../data/catalog';
import { FEATURED_REWARD_SLUG, SITE } from '../../data/site';
import { Icon } from '../ui/Icon';
import { rewardClaimTarget, useClaimDialog } from '../ui/ClaimDialog';

/**
 * Compact mobile-first landing hero. It keeps the reference's logo, title,
 * trust badges and event-drop banner, and adds one prominent CLAIM action that
 * opens the centered claim popup for the featured reward.
 */
export function Hero() {
  const { openClaim } = useClaimDialog();
  const featured = getItemBySlug(FEATURED_REWARD_SLUG) ?? items[0];

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="container">
        <div className="hero__card">
          <div className="hero__content">
            <img
              className="hero__logo"
              src="/assets/logos/steal-an-egg-cover-640.webp"
              srcSet="/assets/logos/steal-an-egg-cover-320.webp 320w, /assets/logos/steal-an-egg-cover-640.webp 640w"
              sizes="(max-width: 640px) 76px, 96px"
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
                  <Icon name={badge.icon} size={13} />
                  {badge.label}
                </li>
              ))}
            </ul>

            <div className="stock-banner">
              <span className="stock-banner__label">
                <Icon name="fire" size={14} />
                {SITE.eventDrop.label}
              </span>
              <span className="stock-banner__count">
                REMAINING: <strong>{SITE.eventDrop.remaining}</strong>
              </span>
            </div>

            <div className="hero__actions">
              <button
                type="button"
                className="btn btn--claim hero__claim"
                onClick={() => openClaim(rewardClaimTarget(featured))}
                data-testid="hero-claim"
              >
                <Icon name="gift" size={17} />
                <span>Claim {featured.name}</span>
              </button>
              <a className="btn btn--ghost hero__browse" href="#reward-catalog">
                Browse {items.length} rewards
                <Icon name="arrowDown" size={15} />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
