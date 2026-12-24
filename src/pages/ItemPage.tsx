import { Link, useParams } from 'react-router-dom';
import { ClaimPanel } from '../components/item/ClaimPanel';
import { RewardGrid } from '../components/rewards/RewardGrid';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { Icon } from '../components/ui/Icon';
import { RewardImage } from '../components/ui/RewardImage';
import { SectionHeading } from '../components/ui/SectionHeading';
import { getCategory, getItemBySlug, getRelatedItems, items } from '../data/catalog';
import { NotFoundPage } from './NotFoundPage';

export function ItemPage() {
  const { slug } = useParams();
  const item = getItemBySlug(slug);
  if (!item) return <NotFoundPage />;

  const category = getCategory(item.category)!;
  const related = getRelatedItems(item, 4);
  const image320 = `/assets/images/${item.slug}-320.webp`;
  const image640 = `/assets/images/${item.slug}-640.webp`;
  const imageHeight = Math.round((640 * item.height) / item.width);

  return (
    <article className="item-page">
      <div className="container">
        <div className="item-breadcrumbs">
          <Breadcrumbs
            items={[
              { label: 'Home', to: '/' },
              { label: category.label, to: `/category/${category.id}` },
              { label: item.name },
            ]}
          />
        </div>

        <div className="item-layout">
          <div className="item-art-card">
            <RewardImage
              src={image640}
              srcSet={`${image320} 320w, ${image640} 640w`}
              sizes="(min-width: 960px) 480px, 92vw"
              alt={item.alt}
              width={640}
              height={imageHeight}
              loading="eager"
              fetchPriority="high"
              className="item-art"
            />
          </div>

          <div className="item-info">
            <p className="eyebrow">
              <Icon name={category.icon} size={15} />
              {category.label}
            </p>
            <h1>{item.name}</h1>
            <div className="item-meta">
              {item.tag && <span className="tag-badge">{item.tag}</span>}
              <span className="meta-chip">
                Catalog #{String(item.order).padStart(2, '0')} of {items.length}
              </span>
            </div>

            <p className="item-summary">
              This reward is listed in the Steal An Egg{' '}
              <Link to={`/category/${category.id}`}>{category.label}</Link> catalog.
              {item.tag ? ` It appears with the “${item.tag}” tag.` : ''}
            </p>

            <ClaimPanel item={item} />

            <div className="item-actions">
              <Link to={`/category/${category.id}`} className="btn btn--ghost">
                <Icon name="arrowLeft" size={16} />
                Back to {category.shortLabel}
              </Link>
              <Link to="/rewards" className="btn btn--ghost">
                All rewards
              </Link>
            </div>
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="section related-section" aria-labelledby="related-heading">
          <div className="container">
            <SectionHeading id="related-heading" icon={category.icon} title={`More in ${category.label}`} />
            <RewardGrid items={related} />
          </div>
        </section>
      )}
    </article>
  );
}
