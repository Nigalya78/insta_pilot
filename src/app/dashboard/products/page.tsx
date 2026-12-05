import { Suspense } from "react";
import { ProductCatalogueClient } from "@/components/products/product-catalogue-client";
import { requireDashboardShellContext } from "@/lib/tenant/shell-context";

export const instant = false;

export default async function ProductsDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const { workspace } = await searchParams;
  const { user, workspaces, currentWorkspace } = await requireDashboardShellContext(workspace);

  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--ip-bg-secondary)] flex items-center justify-center text-sm text-[var(--ip-text-muted)]">Loading products...</div>}>
      <ProductCatalogueClient
        workspaces={workspaces}
        currentSlug={currentWorkspace.slug}
        user={user}
      />
    </Suspense>
  );
}
