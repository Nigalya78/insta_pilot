export default function DashboardLoading() {
  return (
    <div className="min-h-screen flex bg-[var(--ip-bg-secondary)] text-[var(--ip-text)]">
      {/* Sidebar Skeleton (Desktop) */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-[var(--ip-border)] bg-[var(--ip-surface)] p-4 space-y-6">
        <div className="h-8 w-32 rounded-lg bg-[var(--ip-bg-secondary)] animate-pulse" />
        <div className="space-y-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="h-9 rounded-lg bg-[var(--ip-bg-secondary)] animate-pulse" />
          ))}
        </div>
        <div className="space-y-2 pt-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-9 rounded-lg bg-[var(--ip-bg-secondary)] animate-pulse" />
          ))}
        </div>
      </aside>

      {/* Main Content Skeleton */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b border-[var(--ip-border)] bg-[var(--ip-surface)] px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <div className="h-6 w-40 rounded-md bg-[var(--ip-bg-secondary)] animate-pulse" />
          <div className="h-8 w-28 rounded-lg bg-[var(--ip-bg-secondary)] animate-pulse" />
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-7 w-48 rounded-lg bg-[var(--ip-surface)] animate-pulse" />
              <div className="h-4 w-72 rounded-md bg-[var(--ip-surface)] animate-pulse" />
            </div>
            <div className="h-9 w-32 rounded-lg bg-[var(--ip-surface)] animate-pulse" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-28 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)] p-4 animate-pulse"
              />
            ))}
          </div>

          <div className="h-72 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)] animate-pulse" />
        </main>
      </div>
    </div>
  );
}
