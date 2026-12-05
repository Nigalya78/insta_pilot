import { KnowledgeClient } from "@/components/knowledge/knowledge-client";
import { AppShell } from "@/components/dashboard/app-shell";
import { requireDashboardShellContext } from "@/lib/tenant/shell-context";

export const instant = false;

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const { workspace } = await searchParams;
  const { user, workspaces, currentWorkspace } = await requireDashboardShellContext(workspace);

  return (
    <AppShell
      workspaces={workspaces}
      currentWorkspace={currentWorkspace}
      user={user}
      pageTitle="Knowledge Base"
    >
      <KnowledgeClient slug={currentWorkspace.slug} role={currentWorkspace.role} />
    </AppShell>
  );
}
