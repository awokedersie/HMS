import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Generates compact page number sequence with ellipsis markers,
 * matching the Patient Directory pagination layout.
 */
export function buildPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

/**
 * Client-side pagination state helper that safely clamps page bounds
 * when filtering or searching shrinks the dataset.
 */
export function useClientPagination<T>(items: T[], defaultLimit = 10) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(defaultLimit);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * limit;
    return items.slice(start, start + limit);
  }, [items, safePage, limit]);

  const handleLimitChange = (newLimit: number) => {
    setLimit(newLimit);
    setPage(1);
  };

  return {
    page: safePage,
    setPage,
    limit,
    setLimit: handleLimitChange,
    totalItems,
    totalPages,
    paginatedItems,
  };
}

export interface TablePaginationProps {
  page: number;
  limit: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  itemLabel?: string;
  pageSizeOptions?: number[];
  roundedFooter?: boolean;
}

/**
 * Unified Patient Directory style pagination footer for all system tables.
 */
export const TablePagination: React.FC<TablePaginationProps> = ({
  page,
  limit,
  totalItems,
  onPageChange,
  onLimitChange,
  itemLabel = 'items',
  pageSizeOptions = [10, 25, 50],
  roundedFooter = true,
}) => {
  if (totalItems <= 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / limit));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * limit + 1;
  const endIndex = Math.min(safePage * limit, totalItems);
  const pageButtons = buildPageNumbers(safePage, totalPages);

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-border bg-card ${
        roundedFooter ? 'rounded-b-2xl' : 'rounded-b-xl'
      } text-xs text-muted-foreground`}
    >
      <div>
        Showing <span className="font-semibold text-foreground">{startIndex}–{endIndex}</span> of{' '}
        <span className="font-semibold text-foreground">{totalItems.toLocaleString()}</span> {itemLabel}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {onLimitChange && (
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              aria-label="Rows per page"
              value={limit}
              onChange={e => onLimitChange(Number(e.target.value))}
              className="h-8 px-2.5 rounded-lg border border-border bg-background text-foreground font-semibold text-xs focus:outline-none focus:ring-2 focus:ring-primary/40 cursor-pointer"
            >
              {pageSizeOptions.map(n => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            aria-label="Previous page"
            className="w-8 h-8 rounded-lg border border-border bg-background flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {pageButtons.map((item, idx) =>
            item === 'ellipsis' ? (
              <span
                key={`el-${idx}`}
                className="w-8 h-8 flex items-center justify-center text-muted-foreground"
              >
                ...
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => onPageChange(item)}
                className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  safePage === item
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'border border-border bg-background text-foreground hover:bg-secondary'
                }`}
              >
                {item}
              </button>
            )
          )}

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            aria-label="Next page"
            className="w-8 h-8 rounded-lg border border-border bg-background flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default TablePagination;
