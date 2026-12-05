interface ProductEmptyStateProps {
  isFiltered?: boolean;
  onClearFilters?: () => void;
  onAddProduct?: () => void;
}

export function ProductEmptyState({
  isFiltered,
  onClearFilters,
  onAddProduct,
}: ProductEmptyStateProps) {
  if (isFiltered) {
    return (
      <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] p-12 text-center shadow-xs">
        <div className="w-12 h-12 rounded-full bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] mx-auto flex items-center justify-center mb-4">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
        <h3 className="text-base font-semibold text-[var(--ip-text)]">
          No matching products found
        </h3>
        <p className="mt-1 text-sm text-[var(--ip-text-secondary)] max-w-sm mx-auto">
          We couldn&apos;t find any products matching your current search or filter criteria.
        </p>
        {onClearFilters && (
          <div className="mt-5">
            <button
              onClick={onClearFilters}
              className="inline-flex items-center px-4 py-2 text-sm font-medium rounded-lg text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition"
            >
              Clear All Filters
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-[var(--ip-surface)] rounded-xl border-2 border-dashed border-[var(--ip-border)] p-12 text-center">
      <div className="w-14 h-14 rounded-2xl bg-blue-50 text-[#833AB4] mx-auto flex items-center justify-center mb-4 border border-blue-100">
        <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        </svg>
      </div>
      <h3 className="text-lg font-semibold text-[var(--ip-text)]">
        No products in this workspace yet
      </h3>
      <p className="mt-1 text-sm text-[var(--ip-text-secondary)] max-w-md mx-auto">
        Build your Instagram sales catalogue by adding your first product. You can create multiple variants, set tiered prices, and link image metadata.
      </p>
      {onAddProduct && (
        <div className="mt-6">
          <button
            onClick={onAddProduct}
            className="inline-flex items-center px-4 py-2.5 text-sm font-medium rounded-lg text-white bg-[#833AB4] hover:bg-[#712F9D] shadow-xs transition"
          >
            <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add First Product
          </button>
        </div>
      )}
    </div>
  );
}

