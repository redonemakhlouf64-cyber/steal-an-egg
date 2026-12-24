import { Link } from 'react-router-dom';
import { categories } from '../../data/catalog';
import { SITE } from '../../data/site';
import { Icon } from '../ui/Icon';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__grid">
          <div className="footer-about">
            <Link to="/" className="footer-brand" aria-label="Steal An Egg — Home">
              <img src="/assets/icons/icon.svg" width={42} height={42} alt="" />
              <span>
                <strong>Steal An Egg</strong>
                <span>{SITE.tagline}</span>
              </span>
            </Link>
            <p>
              Browse the Steal An Egg event reward catalog — pets, trails and eggs — with artwork, item details and
              category search.
            </p>
          </div>

          <nav className="footer-col" aria-label="Rewards">
            <h2>Rewards</h2>
            <ul>
              <li>
                <Link to="/rewards">All Rewards</Link>
              </li>
              {categories.map((category) => (
                <li key={category.id}>
                  <Link to={`/category/${category.id}`}>{category.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav className="footer-col" aria-label="Explore">
            <h2>Explore</h2>
            <ul>
              <li>
                <Link to="/">Home</Link>
              </li>
              <li>
                <Link to="/servers">Private Servers</Link>
              </li>
              <li>
                <a href={SITE.referenceUrl} target="_blank" rel="noopener noreferrer">
                  Reference catalog <Icon name="external" size={13} />
                </a>
              </li>
            </ul>
          </nav>
        </div>

        <div className="footer-bottom">
          <p className="footer-bottom__note">
            © 2026 Steal An Egg Rewards. Game names, artwork and trademarks belong to their respective owners. Not
            affiliated with Roblox Corporation or the game&apos;s developers. Reward delivery is not available in this
            build.
          </p>
          <p>
            Reference:{' '}
            <a href={SITE.referenceUrl} target="_blank" rel="noopener noreferrer">
              {SITE.referenceHost}
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
