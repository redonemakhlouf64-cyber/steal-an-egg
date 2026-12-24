import { Link } from 'react-router-dom';
import { categories, type CategoryId } from '../../data/catalog';

interface CategoryChipsProps {
  current: CategoryId | 'all';
  query?: string;
  /** "buttons" filters in place (home page); "links" navigates to category routes. */
  mode: 'buttons' | 'links';
  onSelect?: (value: CategoryId | 'all') => void;
}

const OPTIONS: Array<{ id: CategoryId | 'all'; label: string }> = [
  { id: 'all', label: 'All Rewards' },
  ...categories.map((category) => ({ id: category.id, label: category.shortLabel })),
];

/** Category filter pills, matching the reference layout but keyboard and screen-reader friendly. */
export function CategoryChips({ current, query, mode, onSelect }: CategoryChipsProps) {
  return (
    <div className="chip-row" role="group" aria-label="Filter rewards by category">
      {OPTIONS.map((option) => {
        const isActive = current === option.id;
        if (mode === 'buttons') {
          return (
            <button
              key={option.id}
              type="button"
              className={`chip${isActive ? ' is-active' : ''}`}
              aria-pressed={isActive}
              onClick={() => onSelect?.(option.id)}
            >
              {option.label}
            </button>
          );
        }
        const base = option.id === 'all' ? '/rewards' : `/category/${option.id}`;
        const to = query ? `${base}?q=${encodeURIComponent(query)}` : base;
        return (
          <Link key={option.id} to={to} className={`chip${isActive ? ' is-active' : ''}`} aria-current={isActive ? 'page' : undefined}>
            {option.label}
          </Link>
        );
      })}
    </div>
  );
}
