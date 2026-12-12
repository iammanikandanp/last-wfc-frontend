import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Reusable pagination control shared across paginated tables and grids.
 */
const Pagination = ({
  page,
  totalPages,
  filteredCount,
  filtered,
  perPage = 10,
  onPage,
  className = 'flex items-center justify-between mt-4',
}) => {
  if (totalPages <= 1) return null;
  const totalItems = filteredCount ?? filtered;
  const hasCount = typeof totalItems === 'number';
  const start = hasCount ? Math.min((page - 1) * perPage + 1, totalItems) : 0;
  const end = hasCount ? Math.min(page * perPage, totalItems) : 0;

  return (
    <div className={className}>
      <p className="text-xs text-slate-400">
        {hasCount ? `Showing ${start}–${end} of ${totalItems}` : `Page ${page} of ${totalPages}`}
      </p>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onPage((p) => Math.max(1, p - 1))}
          disabled={page === 1}
          className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-30 hover:bg-slate-50 transition"
        >
          <ChevronLeft size={14} className="text-slate-600" />
        </button>
        {Array.from({ length: totalPages }, (_, i) => i + 1)
          .filter((n) => n === 1 || n === totalPages || Math.abs(n - page) <= 1)
          .reduce((acc, n, idx, arr) => {
            if (idx > 0 && n - arr[idx - 1] > 1) acc.push('…');
            acc.push(n);
            return acc;
          }, [])
          .map((n, i) =>
            n === '…' ? (
              <span key={`e${i}`} className="px-1 text-slate-400 text-xs">…</span>
            ) : (
              <button
                key={n}
                onClick={() => onPage(n)}
                className={`w-7 h-7 rounded-lg text-xs font-semibold transition ${
                  page === n
                    ? 'bg-slate-800 text-white'
                    : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {n}
              </button>
            )
          )}
        <button
          onClick={() => onPage((p) => Math.min(totalPages, p + 1))}
          disabled={page === totalPages}
          className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-30 hover:bg-slate-50 transition"
        >
          <ChevronRight size={14} className="text-slate-600" />
        </button>
      </div>
    </div>
  );
};

export default Pagination;
