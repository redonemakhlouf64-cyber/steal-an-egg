import { categories, type CategoryId, type RewardItem } from '../data/catalog';

export const PAGE_SIZE = 12;

/** Lowercase, strip diacritics and reduce punctuation to single spaces. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Searchable text for an item: name, tag, category label and hidden aliases. */
export function getSearchHaystack(item: RewardItem): string {
  const category = categories.find((entry) => entry.id === item.category);
  return normalizeSearchText(
    [item.name, item.tag ?? '', category?.label ?? '', category?.shortLabel ?? '', ...(item.searchAliases ?? [])].join(' '),
  );
}

/** Every whitespace-separated token in the query must appear in the item's haystack. */
export function matchesQuery(item: RewardItem, query: string): boolean {
  const normalized = normalizeSearchText(query);
  if (!normalized) return true;
  const haystack = getSearchHaystack(item);
  return normalized.split(' ').every((token) => haystack.includes(token));
}

export function filterRewards(
  list: RewardItem[],
  options: { category?: CategoryId | 'all'; query?: string } = {},
): RewardItem[] {
  const { category = 'all', query = '' } = options;
  return list.filter((item) => (category === 'all' || item.category === category) && matchesQuery(item, query));
}

export interface PaginatedResult<T> {
  page: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  items: T[];
  hasPrevious: boolean;
  hasNext: boolean;
}

/** Clamp out-of-range page numbers so a bad ?page= value never shows an empty page. */
export function paginate<T>(list: T[], page: number, pageSize = PAGE_SIZE): PaginatedResult<T> {
  const totalItems = list.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const requested = Number.isFinite(page) ? Math.trunc(page) : 1;
  const safePage = Math.min(Math.max(1, requested), totalPages);
  const start = (safePage - 1) * pageSize;
  const pageItems = list.slice(start, start + pageSize);
  return {
    page: safePage,
    totalPages,
    pageSize,
    totalItems,
    startIndex: totalItems === 0 ? 0 : start + 1,
    endIndex: totalItems === 0 ? 0 : start + pageItems.length,
    items: pageItems,
    hasPrevious: safePage > 1,
    hasNext: safePage < totalPages,
  };
}

export function parsePageParam(value: string | null | undefined): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

/** Compact page list with ellipses for long result sets. */
export function getPageList(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = new Set<number>([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
  const result: Array<number | 'ellipsis'> = [];
  sorted.forEach((page, index) => {
    if (index > 0) {
      const previous = sorted[index - 1];
      if (page - previous === 2) result.push(previous + 1);
      else if (page - previous > 2) result.push('ellipsis');
    }
    result.push(page);
  });
  return result;
}

export function summarizeResults(count: number, total: number, query: string, categoryLabel?: string): string {
  const trimmed = query.trim();
  if (trimmed) {
    const label = categoryLabel ? ` in ${categoryLabel}` : '';
    return `${count} ${count === 1 ? 'reward' : 'rewards'} match “${trimmed}”${label}.`;
  }
  if (count === total) return `All ${total} rewards.`;
  return `${count} of ${total} rewards${categoryLabel ? ` in ${categoryLabel}` : ''}.`;
}
