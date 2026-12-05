export default function RootLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--ip-bg-secondary)]">
      <div className="flex items-center gap-3 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)] px-4 py-3 shadow-xs">
        <span className="h-4 w-4 rounded-full border-2 border-[#833AB4] border-t-transparent animate-spin" />
        <span className="text-xs font-medium text-[var(--ip-text-secondary)]">Loading...</span>
      </div>
    </div>
  );
}
