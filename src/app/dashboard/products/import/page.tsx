import { Suspense } from "react";
import Link from "next/link";
import { requireDashboardShellContext } from "@/lib/tenant/shell-context";
import { AppShell } from "@/components/dashboard/app-shell";
import { PageHeader } from "@/components/ui/design-system";
import { CsvImporter } from "@/components/products/csv-importer";

export const instant = false;

export default async function ProductCsvImportPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const { workspace: querySlug } = await searchParams;
  const { user, workspaces, currentWorkspace } = await requireDashboardShellContext(querySlug);

  return (
    <AppShell
      workspaces={workspaces}
      currentWorkspace={currentWorkspace}
      user={user}
      pageTitle="Import Products"
    >
      <div className="space-y-6">
        <PageHeader
          title="Import Products (CSV)"
          description="Bulk upload products and variants into your catalogue."
          actions={
            <Link
              href={`/dashboard/products?workspace=${encodeURIComponent(currentWorkspace.slug)}`}
              className="px-3.5 py-2 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] text-xs font-medium text-[var(--ip-text)] transition-colors"
            >
              ← Back to Products
            </Link>
          }
        />

        <Suspense
          fallback={
            <div className="py-12 text-center text-sm text-[var(--ip-text-muted)]">
              Loading CSV importer...
            </div>
          }
        >
          <CsvImporter workspaceSlug={currentWorkspace.slug} />
        </Suspense>
      </div>
    </AppShell>
  );
}
