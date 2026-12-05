export function ProductTableSkeleton() {
  return (
    <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-[var(--ip-text-secondary)]">
          <thead className="bg-[var(--ip-bg-secondary)] border-b border-[var(--ip-border)] text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
            <tr>
              <th className="py-3.5 px-4 w-14">Image</th>
              <th className="py-3.5 px-4">Product</th>
              <th className="py-3.5 px-4">Category</th>
              <th className="py-3.5 px-4">Type</th>
              <th className="py-3.5 px-4">Variants</th>
              <th className="py-3.5 px-4">Price Range</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4">Last Updated</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ip-divider)]">
            {Array.from({ length: 5 }).map((_, idx) => (
              <tr key={idx} className="animate-pulse">
                <td className="py-4 px-4">
                  <div className="w-10 h-10 rounded-lg bg-[var(--ip-border)]" />
                </td>
                <td className="py-4 px-4">
                  <div className="h-4 w-40 bg-[var(--ip-border)] rounded mb-1.5" />
                  <div className="h-3 w-24 bg-[var(--ip-bg-secondary)] rounded" />
                </td>
                <td className="py-4 px-4">
                  <div className="h-5 w-20 bg-[var(--ip-border)] rounded-full" />
                </td>
                <td className="py-4 px-4">
                  <div className="h-5 w-16 bg-[var(--ip-border)] rounded-full" />
                </td>
                <td className="py-4 px-4">
                  <div className="h-4 w-12 bg-[var(--ip-border)] rounded" />
                </td>
                <td className="py-4 px-4">
                  <div className="h-4 w-24 bg-[var(--ip-border)] rounded" />
                </td>
                <td className="py-4 px-4">
                  <div className="h-5 w-16 bg-[var(--ip-border)] rounded-full" />
                </td>
                <td className="py-4 px-4">
                  <div className="h-4 w-20 bg-[var(--ip-border)] rounded" />
                </td>
                <td className="py-4 px-4 text-right">
                  <div className="inline-flex space-x-2">
                    <div className="w-7 h-7 bg-[var(--ip-border)] rounded-lg" />
                    <div className="w-7 h-7 bg-[var(--ip-border)] rounded-lg" />
                    <div className="w-7 h-7 bg-[var(--ip-border)] rounded-lg" />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

