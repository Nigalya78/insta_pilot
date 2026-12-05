"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard error:", error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="max-w-md rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)] p-6 text-center">
        <h2 className="text-lg font-semibold text-[var(--ip-text)]">Something went wrong</h2>
        <p className="mt-2 text-sm text-[var(--ip-text-secondary)]">
          This page hit an unexpected error. Your data is safe — try again, or reload if it keeps happening.
        </p>
        {error.digest && (
          <p className="mt-2 font-mono text-[11px] text-[var(--ip-text-muted)]">Ref: {error.digest}</p>
        )}
        <div className="mt-4 flex justify-center gap-2">
          <button
            onClick={reset}
            className="rounded-lg bg-[#833AB4] px-4 py-2 text-sm font-semibold text-white hover:bg-[#712F9D]"
          >
            Try again
          </button>
          <Link
            href="/dashboard"
            className="rounded-lg border border-[var(--ip-border)] px-4 py-2 text-sm font-medium text-[var(--ip-text-secondary)]"
          >
            Dashboard home
          </Link>
        </div>
      </div>
    </div>
  );
}
