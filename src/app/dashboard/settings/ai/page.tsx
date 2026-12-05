import { AISettingsClient } from "@/components/settings/ai-settings-client";
import { AppShell } from "@/components/dashboard/app-shell";
import { requireDashboardShellContext } from "@/lib/tenant/shell-context";

export const instant = false;

export default async function AISettingsPage({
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
      pageTitle="AI Control Centre"
    >
      <AISettingsClient slug={currentWorkspace.slug} />
    </AppShell>
  );
}
