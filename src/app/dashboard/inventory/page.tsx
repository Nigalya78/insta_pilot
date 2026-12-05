import { Suspense } from "react";
import { InventoryDashboardClient } from "@/components/inventory/inventory-dashboard-client";
import { requireDashboardShellContext } from "@/lib/tenant/shell-context";

export const instant = false;

export default async function InventoryDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const { workspace } = await searchParams;
  const { user, workspaces, currentWorkspace } = await requireDashboardShellContext(workspace);

  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--ip-bg-secondary)] flex items-center justify-center text-sm text-[var(--ip-text-muted)]">Loading inventory...</div>}>
      <InventoryDashboardClient
        workspaces={workspaces}
        currentSlug={currentWorkspace.slug}
        user={user}
      />
    </Suspense>
  );
}
