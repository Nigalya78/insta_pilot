export function ProductTableSkeleton() {
  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-slate-500">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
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
          <tbody className="divide-y divide-slate-100">
            {Array.from({ length: 5 }).map((_, idx) => (
              <tr key={idx} className="animate-pulse">
                <td className="py-4 px-4">
                  <div className="w-10 h-10 rounded-lg bg-slate-200" />
                </td>
                <td className="py-4 px-4">
                  <div className="h-4 w-40 bg-slate-200 rounded mb-1.5" />
                  <div className="h-3 w-24 bg-slate-100 rounded" />
                </td>
                <td className="py-4 px-4">
                  <div className="h-5 w-20 bg-slate-200 rounded-full" />
                </td>
                <td className="py-4 px-4">
                  <div className="h-5 w-16 bg-slate-200 rounded-full" />
                </td>
                <td className="py-4 px-4">
                  <div className="h-4 w-12 bg-slate-200 rounded" />
                </td>
                <td className="py-4 px-4">
                  <div className="h-4 w-24 bg-slate-200 rounded" />
                </td>
                <td className="py-4 px-4">
                  <div className="h-5 w-16 bg-slate-200 rounded-full" />
                </td>
                <td className="py-4 px-4">
                  <div className="h-4 w-20 bg-slate-200 rounded" />
                </td>
                <td className="py-4 px-4 text-right">
                  <div className="inline-flex space-x-2">
                    <div className="w-7 h-7 bg-slate-200 rounded-lg" />
                    <div className="w-7 h-7 bg-slate-200 rounded-lg" />
                    <div className="w-7 h-7 bg-slate-200 rounded-lg" />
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

