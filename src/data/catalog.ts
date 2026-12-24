import type { IconName } from '../components/ui/Icon';
import catalogJson from './catalog.json';

export type CategoryId = 'pets' | 'trails' | 'eggs';

export interface RewardItem {
  /** Position in the reference catalog (1-based). */
  order: number;
  slug: string;
  name: string;
  category: CategoryId;
  /** Stock / event tag shown on the reference card, if any. */
  tag: string | null;
  alt: string;
  /** Original filename and source URL from the reference website. */
  originalFilename: string;
  sourceUrl: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
  /** Extra search terms that are not shown in the UI. */
  searchAliases?: string[];
}

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  description: string;
  icon: IconName;
}

export const categories: CategoryMeta[] = [
  {
    id: 'pets',
    label: 'Pets & Event Rewards',
    shortLabel: 'Pets',
    description: 'Event pets, limited drops and exclusive rewards featured in the Steal An Egg catalog.',
    icon: 'paw',
  },
  {
    id: 'trails',
    label: 'Trails',
    shortLabel: 'Trails',
    description: 'Treadmills and trails featured in the Steal An Egg catalog.',
    icon: 'bolt',
  },
  {
    id: 'eggs',
    label: 'Eggs',
    shortLabel: 'Eggs',
    description: 'Eggs featured in the Steal An Egg catalog.',
    icon: 'egg',
  },
];

export const items: RewardItem[] = catalogJson as RewardItem[];

export interface PrivateServer {
  id: string;
  name: string;
  serverId: string;
  badge: string;
  capacity: string;
}

export const privateServers: PrivateServer[] = [
  { id: 'server-1', name: 'Private Server #1', serverId: '2e9a-4f2b', badge: '+1 Slot Open', capacity: '0 of 1 people max' },
  { id: 'server-2', name: 'Private Server #2', serverId: '57eed-4a9d', badge: '+1 Slot Open', capacity: '0 of 1 people max' },
];

export function isCategoryId(value: string | null | undefined): value is CategoryId {
  return value === 'pets' || value === 'trails' || value === 'eggs';
}

export function getCategory(id: string | null | undefined): CategoryMeta | undefined {
  return categories.find((category) => category.id === id);
}

export function getItemsByCategory(id: CategoryId): RewardItem[] {
  return items.filter((item) => item.category === id);
}

export function getItemBySlug(slug: string | null | undefined): RewardItem | undefined {
  return items.find((item) => item.slug === slug);
}

export function getCategoryCounts(): Record<CategoryId, number> {
  return items.reduce(
    (counts, item) => {
      counts[item.category] += 1;
      return counts;
    },
    { pets: 0, trails: 0, eggs: 0 } as Record<CategoryId, number>,
  );
}

/** Up to `limit` other rewards from the same category, wrapping to the start of the list. */
export function getRelatedItems(item: RewardItem, limit = 4): RewardItem[] {
  const siblings = getItemsByCategory(item.category).filter((candidate) => candidate.slug !== item.slug);
  if (siblings.length === 0) return [];
  return Array.from({ length: Math.min(limit, siblings.length) }, (_, index) => siblings[index % siblings.length]);
}

export function getCategoryHref(id: CategoryId): string {
  return `/category/${id}`;
}

export function getItemHref(slug: string): string {
  return `/item/${slug}`;
}
