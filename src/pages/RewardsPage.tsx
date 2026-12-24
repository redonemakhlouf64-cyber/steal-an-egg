import { useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CategoryChips } from '../components/rewards/CategoryChips';
import { RewardGrid } from '../components/rewards/RewardGrid';
import { EmptyState } from '../components/ui/EmptyState';
import { Icon } from '../components/ui/Icon';
import { PageHero } from '../components/ui/PageHero';
import { Pagination } from '../components/ui/Pagination';
import { SearchBar } from '../components/ui/SearchBar';
import { getCategoryCounts, items } from '../data/catalog';
import { scrollToElement } from '../lib/a11y';
import { filterRewards, paginate, parsePageParam, summarizeResults } from '../lib/rewards';

export function RewardsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);
  const query = searchParams.get('q') ?? '';
  const requestedPage = parsePageParam(searchParams.get('page'));
  const trimmedQuery = query.trim();
  const counts = getCategoryCounts();
  const filtered = useMemo(() => filterRewards(items, { query }), [query]);
  const result = paginate(filtered, requestedPage);

  // The header search button sends visitors here with ?focus=search.
  useEffect(() => {
    if (searchParams.get('focus') !== 'search') return;
    inputRef.current?.focus({ preventScroll: true });
    scrollToElement('catalog-top');
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete('focus');
        return next;
      },
      { replace: true },
    );
  }, [searchParams, setSearchParams]);

  function setQuery(value: string): void {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set('q', value);
        else next.delete('q');
        next.delete('page');
        next.delete('focus');
        return next;
      },
      { replace: true },
    );
  }

  function clearQuery(): void {
    setQuery('');
    inputRef.current?.focus();
  }

  function goToPage(nextPage: number): void {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (nextPage > 1) next.set('page', String(nextPage));
        else next.delete('page');
        next.delete('focus');
        return next;
      },
      { replace: false },
    );
    scrollToElement('catalog-top');
  }

  return (
    <>
      <PageHero
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'All Rewards' }]}
        eyebrow="Reward catalog"
        eyebrowIcon="gift"
        title="All Event Rewards"
        description={`Browse all ${items.length} rewards in the Steal An Egg catalog: ${counts.pets} pets and event rewards, ${counts.trails} trails and ${counts.eggs} eggs.`}
      />

      <section className="section catalog-section catalog-section--page" aria-label="Reward catalog">
        <div className="container" id="catalog-top">
          <div className="catalog-toolbar">
            <SearchBar id="catalog-search" inputRef={inputRef} value={query} onChange={setQuery} onClear={clearQuery} />
            <CategoryChips mode="links" current="all" query={trimmedQuery} />
          </div>

          <div className="catalog-summary-row">
            <p role="status" aria-live="polite" id="catalog-status">
              {trimmedQuery
                ? summarizeResults(filtered.length, items.length, query)
                : `Showing ${result.startIndex}–${result.endIndex} of ${filtered.length} rewards`}
            </p>
            {result.totalPages > 1 && (
              <span className="catalog-summary-row__meta">
                Page {result.page} of {result.totalPages}
              </span>
            )}
          </div>

          <div id="catalog-results">
            {filtered.length === 0 ? (
              <EmptyState
                title={`No rewards found matching “${trimmedQuery}”`}
                message="No rewards found matching your search. Check the spelling, try a different reward name, or clear the search to browse everything."
              >
                <button type="button" className="btn btn--primary" onClick={clearQuery}>
                  <Icon name="close" size={16} />
                  Clear search
                </button>
              </EmptyState>
            ) : (
              <RewardGrid items={result.items} showCategory eagerCount={4} />
            )}
          </div>

          <Pagination page={result.page} totalPages={result.totalPages} onChange={goToPage} />
        </div>
      </section>
    </>
  );
}
