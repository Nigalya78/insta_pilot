"use client";

interface ProductPaginationProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPageChange: (newPage: number) => void;
}

export function ProductPagination({
  page,
  totalPages,
  total,
  limit,
  onPageChange,
}: ProductPaginationProps) {
  if (total === 0) return null;

  const start = (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);

  // Generate page numbers
  const pages: number[] = [];
  const maxButtons = 5;
  let startPage = Math.max(1, page - Math.floor(maxButtons / 2));
  const endPage = Math.min(totalPages, startPage + maxButtons - 1);

  if (endPage - startPage + 1 < maxButtons) {
    startPage = Math.max(1, endPage - maxButtons + 1);
  }

  for (let i = startPage; i <= endPage; i++) {
    pages.push(i);
  }

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 text-sm text-[var(--ip-text-secondary)]">
      <div>
        Showing <span className="font-semibold text-[var(--ip-text)]">{start}</span> to{" "}
        <span className="font-semibold text-[var(--ip-text)]">{end}</span> of{" "}
        <span className="font-semibold text-[var(--ip-text)]">{total}</span> products
      </div>

      <div className="inline-flex items-center space-x-1.5">
        {/* Previous Button */}
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="px-3 py-1.5 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] text-[var(--ip-text-secondary)] font-medium hover:bg-[var(--ip-bg-secondary)] disabled:opacity-40 disabled:cursor-not-allowed transition text-xs flex items-center"
        >
          <svg className="w-3.5 h-3.5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Previous
        </button>

        {/* Page Number Buttons */}
        {pages.map((p) => (
          <button
            key={p}
            onClick={() => onPageChange(p)}
            className={`w-8 h-8 rounded-lg text-xs font-semibold transition ${
              p === page
                ? "bg-[#833AB4] text-white shadow-xs"
                : "bg-[var(--ip-surface)] border border-[var(--ip-border)] text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)]"
            }`}
          >
            {p}
          </button>
        ))}

        {/* Next Button */}
        <button
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          className="px-3 py-1.5 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] text-[var(--ip-text-secondary)] font-medium hover:bg-[var(--ip-bg-secondary)] disabled:opacity-40 disabled:cursor-not-allowed transition text-xs flex items-center"
        >
          Next
          <svg className="w-3.5 h-3.5 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </div>
  );
}

