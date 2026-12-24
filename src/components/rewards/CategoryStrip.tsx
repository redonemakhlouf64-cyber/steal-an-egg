import { Link } from 'react-router-dom';
import { categories } from '../../data/catalog';
import { Icon } from '../ui/Icon';
import { SectionHeading } from '../ui/SectionHeading';

/** Cross-links to the other categories (and the full catalog) at the end of a category page. */
export function CategoryStrip() {
  return (
    <section className="section category-strip" aria-labelledby="more-categories-heading">
      <div className="container">
        <SectionHeading id="more-categories-heading" icon="sparkles" title="Keep Exploring" />
        <div className="category-cards">
          <Link to="/rewards" className="category-card">
            <span className="category-card__icon" aria-hidden="true">
              <Icon name="gift" size={20} />
            </span>
            <span className="category-card__text">
              <strong>All Rewards</strong>
              <small>Browse the full catalog</small>
            </span>
            <Icon name="arrowRight" size={18} />
          </Link>
          {categories.map((category) => (
            <Link key={category.id} to={`/category/${category.id}`} className="category-card">
              <span className="category-card__icon" aria-hidden="true">
                <Icon name={category.icon} size={20} />
              </span>
              <span className="category-card__text">
                <strong>{category.label}</strong>
                <small>Open category</small>
              </span>
              <Icon name="arrowRight" size={18} />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
