import { Link, useSearchParams } from 'react-router-dom';
import { Hero } from '../components/home/Hero';
import { PrivateServersSection } from '../components/home/PrivateServersSection';
import { CategoryChips } from '../components/rewards/CategoryChips';
import { RewardGrid } from '../components/rewards/RewardGrid';
import { EmptyState } from '../components/ui/EmptyState';
import { Icon } from '../components/ui/Icon';
import { SearchBar } from '../components/ui/SearchBar';
import { SectionHeading } from '../components/ui/SectionHeading';
import {
  categories,
  getCategory,
  isCategoryId,
  items,
  type CategoryId,
} from '../data/catalog';
import { filterRewards, summarizeResults } from '../lib/rewards';

export function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';
  const categoryParam = searchParams.get('category');
  const activeCategory: CategoryId | 'all' = isCategoryId(categoryParam) ? categoryParam : 'all';
  const trimmedQuery = query.trim();

  function updateParams(updates: { q?: string; category?: CategoryId | 'all' }): void {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if ('q' in updates) {
          const value = updates.q ?? '';
          if (value) next.set('q', value);
          else next.delete('q');
        }
        if ('category' in updates) {
          const value = updates.category ?? 'all';
          if (value === 'all') next.delete('category');
          else next.set('category', value);
        }
        next.delete('focus');
        return next;
      },
      { replace: true },
    );
  }

  const groups = categories
    .filter((category) => activeCategory === 'all' || category.id === activeCategory)
    .map((category) => ({
      category,
      visible: filterRewards(items, { category: category.id, query }),
    }))
    .filter((group) => group.visible.length > 0);

  const visibleTotal = groups.reduce((sum, group) => sum + group.visible.length, 0);
  const hasActiveFilters = trimmedQuery !== '' || activeCategory !== 'all';
  const summary = summarizeResults(
    visibleTotal,
    items.length,
    query,
    activeCategory === 'all' ? undefined : getCategory(activeCategory)?.label,
  );
  const resetFilters = () => updateParams({ q: '', category: 'all' });

  return (
    <>
      <Hero />
      <PrivateServersSection />

      <section className="section catalog-section" id="reward-catalog" aria-labelledby="catalog-heading">
        <div className="container">
          <SectionHeading id="catalog-heading" icon="gift" title="Reward Catalog" />
          <p className="section-lead">
            Search the full Steal An Egg reward list by name or filter it by category. Every listing opens a detail page
            with artwork and claim status.
          </p>

          <div className="catalog-toolbar">
            <SearchBar
              id="catalog-search"
              value={query}
              onChange={(value) => updateParams({ q: value })}
              onClear={() => updateParams({ q: '' })}
            />
            <CategoryChips mode="buttons" current={activeCategory} onSelect={(value) => updateParams({ category: value })} />
          </div>

          <div className="catalog-summary-row">
            <p role="status" aria-live="polite" id="catalog-status">
              {summary}
            </p>
            {hasActiveFilters && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={resetFilters}>
                <Icon name="close" size={15} />
                Reset filters
              </button>
            )}
          </div>

          <div id="catalog-results">
            {groups.length === 0 ? (
              <EmptyState
                title="No rewards found"
                message={`No rewards found matching your search${trimmedQuery ? ` for “${trimmedQuery}”` : ''}. Try a different name or clear the filters to see the full catalog.`}
              >
                <button type="button" className="btn btn--primary" onClick={resetFilters}>
                  Clear filters
                </button>
              </EmptyState>
            ) : (
              groups.map(({ category, visible }) => (
                <div className="catalog-group" key={category.id}>
                  <SectionHeading
                    as="h3"
                    id={`group-${category.id}`}
                    icon={category.icon}
                    title={category.label}
                    count={visible.length}
                    action={
                      <Link to={`/category/${category.id}`} className="section-heading__link">
                        View category
                        <Icon name="arrowRight" size={15} />
                      </Link>
                    }
                  />
                  <RewardGrid items={visible} />
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </>
  );
}
