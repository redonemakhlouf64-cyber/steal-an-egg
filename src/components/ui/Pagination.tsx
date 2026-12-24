import { getPageList } from '../../lib/rewards';
import { Icon } from './Icon';

interface PaginationProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, totalPages, onChange }: PaginationProps) {
  if (totalPages <= 1) return null;
  const pages = getPageList(page, totalPages);
  return (
    <nav className="pagination" aria-label="Catalog pagination">
      <button type="button" className="pagination__btn" onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
        <Icon name="chevronLeft" size={16} />
        <span>Prev</span>
      </button>
      <ul className="pagination__pages">
        {pages.map((entry, index) =>
          entry === 'ellipsis' ? (
            <li key={`ellipsis-${index}`} className="pagination__ellipsis" aria-hidden="true">
              …
            </li>
          ) : (
            <li key={entry}>
              <button
                type="button"
                className={`pagination__btn pagination__num${entry === page ? ' is-current' : ''}`}
                onClick={() => onChange(entry)}
                aria-label={`Page ${entry}`}
                aria-current={entry === page ? 'page' : undefined}
              >
                {entry}
              </button>
            </li>
          ),
        )}
      </ul>
      <button type="button" className="pagination__btn" onClick={() => onChange(page + 1)} disabled={page >= totalPages} aria-label="Next page">
        <span>Next</span>
        <Icon name="chevronRight" size={16} />
      </button>
    </nav>
  );
}
