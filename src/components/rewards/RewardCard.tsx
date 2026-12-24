import { Link } from 'react-router-dom';
import type { RewardItem } from '../../data/catalog';
import { getCategory } from '../../data/catalog';
import { RewardImage } from '../ui/RewardImage';

interface RewardCardProps {
  item: RewardItem;
  showCategory?: boolean;
  eager?: boolean;
}

/** Catalog card: artwork, name, optional event tag and a Claim Item call to action. */
export function RewardCard({ item, showCategory = false, eager = false }: RewardCardProps) {
  const category = getCategory(item.category);
  const href = `/item/${item.slug}`;
  const image320 = `/assets/images/${item.slug}-320.webp`;
  const image640 = `/assets/images/${item.slug}-640.webp`;
  const titleId = `reward-${item.slug}-title`;

  return (
    <article className="reward-card" aria-labelledby={titleId}>
      {item.tag && <span className="reward-card__tag">{item.tag}</span>}
      <Link to={href} className="reward-card__art" aria-label={`View ${item.name}`} tabIndex={-1}>
        <RewardImage
          src={image640}
          srcSet={`${image320} 320w, ${image640} 640w`}
          sizes="(min-width: 1024px) 250px, (min-width: 620px) 28vw, 42vw"
          alt={item.alt}
          width={640}
          height={Math.round((640 * item.height) / item.width)}
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={eager ? 'high' : 'auto'}
        />
      </Link>
      <h3 className="reward-card__title" id={titleId}>
        <Link to={href}>{item.name}</Link>
      </h3>
      {showCategory && category && <p className="reward-card__category">{category.shortLabel}</p>}
      <Link to={`${href}#claim`} className="btn btn--claim btn--block reward-card__claim" aria-label={`Claim ${item.name}`}>
        Claim Item
      </Link>
    </article>
  );
}
