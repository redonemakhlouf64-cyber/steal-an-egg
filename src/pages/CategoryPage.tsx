import { useEffect, useMemo, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CategoryChips } from '../components/rewards/CategoryChips';
import { CategoryStrip } from '../components/rewards/CategoryStrip';
import { RewardGrid } from '../components/rewards/RewardGrid';
import { EmptyState } from '../components/ui/EmptyState';
import { Icon } from '../components/ui/Icon';
import { PageHero } from '../components/ui/PageHero';
import { Pagination } from '../components/ui/Pagination';
import { SearchBar } from '../components/ui/SearchBar';
import { getCategory, getItemsByCategory } from '../data/catalog';
import { scrollToElement } from '../lib/a11y';
import { filterRewards, paginate, parsePageParam, summarizeResults } from '../lib/rewards';
import { NotFoundPage } from './NotFoundPage';

export function CategoryPage() {
  const { category: categoryParam } = useParams();
  const category = getCategory(categoryParam);
  const [searchParams, setSearchParams] = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);
  const query = searchParams.get('q') ?? '';
  const requestedPage = parsePageParam(searchParams.get('page'));
  const trimmedQuery = query.trim();

  const categoryItems = useMemo(() => (category ? getItemsByCategory(category.id) : []), [category]);
  const filtered = useMemo(() => (category ? filterRewards(categoryItems, { query }) : []), [category, categoryItems, query]);
  const result = paginate(filtered, requestedPage);

  useEffect(() => {
    if (searchParams.get('focus') !== 'search' || !category) return;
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
  }, [searchParams, setSearchParams, category]);

  if (!category) return <NotFoundPage />;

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

  const countNoun = categoryItems.length === 1 ? 'reward is' : 'rewards are';

  return (
    <>
      <PageHero
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: category.label }]}
        eyebrow="Category"
        eyebrowIcon={category.icon}
        title={category.label}
        description={`${category.description} ${categoryItems.length} ${countNoun} listed here — search the category or browse the full list below.`}
      />

      <section className="section catalog-section catalog-section--page" aria-label={`${category.label} rewards`}>
        <div className="container" id="catalog-top">
          <div className="catalog-toolbar">
            <SearchBar id="catalog-search" inputRef={inputRef} value={query} onChange={setQuery} onClear={clearQuery} />
            <CategoryChips mode="links" current={category.id} query={trimmedQuery} />
          </div>

          <div className="catalog-summary-row">
            <p role="status" aria-live="polite" id="catalog-status">
              {trimmedQuery
                ? summarizeResults(filtered.length, categoryItems.length, query, category.label)
                : `Showing ${result.startIndex}–${result.endIndex} of ${filtered.length} ${category.shortLabel.toLowerCase()}`}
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
                title={`No ${category.shortLabel.toLowerCase()} found matching “${trimmedQuery}”`}
                message={`No rewards found matching your search in ${category.label}. Clear the search or open the full catalog instead.`}
              >
                <button type="button" className="btn btn--primary" onClick={clearQuery}>
                  <Icon name="close" size={16} />
                  Clear search
                </button>
                <Link to="/rewards" className="btn btn--ghost">
                  All rewards
                </Link>
              </EmptyState>
            ) : (
              <RewardGrid items={result.items} eagerCount={4} />
            )}
          </div>

          <Pagination page={result.page} totalPages={result.totalPages} onChange={goToPage} />
        </div>
      </section>

      <CategoryStrip />
    </>
  );
}
