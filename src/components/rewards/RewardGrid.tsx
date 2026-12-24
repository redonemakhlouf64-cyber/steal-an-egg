import type { RewardItem } from '../../data/catalog';
import { RewardCard } from './RewardCard';

interface RewardGridProps {
  items: RewardItem[];
  showCategory?: boolean;
  eagerCount?: number;
}

export function RewardGrid({ items, showCategory = false, eagerCount = 0 }: RewardGridProps) {
  return (
    <div className="reward-grid">
      {items.map((item, index) => (
        <RewardCard key={item.slug} item={item} showCategory={showCategory} eager={index < eagerCount} />
      ))}
    </div>
  );
}
