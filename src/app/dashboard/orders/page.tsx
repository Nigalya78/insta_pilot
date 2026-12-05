import { Suspense } from "react";
import { OrderListClient } from "@/components/orders/order-list-client";
import { requireDashboardShellContext } from "@/lib/tenant/shell-context";

export const instant = false;

export default async function OrdersDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const { workspace } = await searchParams;
  const { user, workspaces, currentWorkspace } = await requireDashboardShellContext(workspace);

  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--ip-bg-secondary)] flex items-center justify-center text-sm text-[var(--ip-text-muted)]">Loading orders...</div>}>
      <OrderListClient
        workspaces={workspaces}
        currentSlug={currentWorkspace.slug}
        user={user}
      />
    </Suspense>
  );
}
