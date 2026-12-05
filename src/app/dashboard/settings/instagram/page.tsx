import { InstagramSettingsClient } from "@/components/settings/instagram-settings-client";
import { AppShell } from "@/components/dashboard/app-shell";
import { requireDashboardShellContext } from "@/lib/tenant/shell-context";

export const instant = false;

export default async function InstagramSettingsPage({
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
      pageTitle="Connected Accounts"
    >
      <InstagramSettingsClient slug={currentWorkspace.slug} />
    </AppShell>
  );
}
