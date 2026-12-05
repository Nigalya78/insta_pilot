import { prisma } from "@/lib/prisma";
import { requireDashboardShellContext } from "@/lib/tenant/shell-context";
import { AppShell } from "@/components/dashboard/app-shell";
import { WebSettingsClient } from "@/components/settings/web-settings-client";

export const instant = false;

export default async function WebSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const { workspace: wsParam } = await searchParams;
  const { user, workspaces, currentWorkspace } = await requireDashboardShellContext(wsParam);

  const profile = await prisma.businessProfile.findUnique({
    where: { tenantId: currentWorkspace.id },
    select: {
      businessName: true,
      businessEmail: true,
      businessPhone: true,
      currency: true,
      timezone: true,
      defaultLanguage: true,
    },
  });

  return (
    <AppShell
      workspaces={workspaces}
      currentWorkspace={currentWorkspace}
      user={user}
      pageTitle="Settings"
    >
      <WebSettingsClient
        workspace={currentWorkspace}
        user={user}
        profile={profile}
      />
    </AppShell>
  );
}
