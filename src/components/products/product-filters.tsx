"use client";

interface ProductFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  category: string;
  onCategoryChange: (value: string) => void;
  status: string;
  onStatusChange: (value: string) => void;
  categories: string[];
  onReset: () => void;
  isFiltered: boolean;
}

export function ProductFilters({
  search,
  onSearchChange,
  category,
  onCategoryChange,
  status,
  onStatusChange,
  categories,
  onReset,
  isFiltered,
}: ProductFiltersProps) {
  return (
    <div className="bg-[var(--ip-surface)] p-4 rounded-xl border border-[var(--ip-border)] shadow-xs space-y-3 sm:space-y-0 sm:flex sm:items-center sm:gap-3">
      {/* Search Input */}
      <div className="relative flex-1">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--ip-text-muted)]">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search by product name, brand, or slug..."
          className="w-full pl-9 pr-9 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
        />
        {search && (
          <button
            onClick={() => onSearchChange("")}
            className="absolute inset-y-0 right-0 pr-3 flex items-center text-[var(--ip-text-muted)] hover:text-[var(--ip-text-secondary)]"
            aria-label="Clear search"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
        {/* Category Dropdown */}
        <select
          value={category}
          onChange={(e) => onCategoryChange(e.target.value)}
          className="px-3 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text-secondary)] font-medium focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition min-w-[140px]"
        >
          <option value="">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        {/* Status Dropdown */}
        <select
          value={status}
          onChange={(e) => onStatusChange(e.target.value)}
          className="px-3 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text-secondary)] font-medium focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition min-w-[130px]"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="DRAFT">Draft</option>
          <option value="ARCHIVED">Archived</option>
        </select>

        {/* Reset Filter Pill */}
        {isFiltered && (
          <button
            onClick={onReset}
            className="px-3 py-2 text-xs font-semibold rounded-lg text-[var(--ip-text-secondary)] bg-[var(--ip-bg-secondary)] hover:bg-[var(--ip-border)] transition shrink-0"
            title="Reset filters"
          >
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

