import { requireDashboardShellContext } from "@/lib/tenant/shell-context";
import { getWorkspaceDetails } from "@/lib/tenant/service";
import { AppShell } from "@/components/dashboard/app-shell";
import { Badge, Card, PageHeader } from "@/components/ui/design-system";

export const instant = false;

export default async function TeamManagementPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const { workspace: wsParam } = await searchParams;
  const { user, workspaces, currentWorkspace } = await requireDashboardShellContext(wsParam);
  const details = await getWorkspaceDetails(user.id, currentWorkspace.slug);

  return (
    <AppShell
      workspaces={workspaces}
      currentWorkspace={currentWorkspace}
      user={user}
      pageTitle="Team Management"
    >
      <div className="space-y-6">
        <PageHeader
          title="Team Management"
          description={`Members and RBAC roles for ${currentWorkspace.name}`}
          actions={<Badge variant="ai">Your Role: {details.currentRole}</Badge>}
        />

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] text-xs text-[var(--ip-text-secondary)]">
                  <th className="py-3 px-4 font-medium">Member</th>
                  <th className="py-3 px-4 font-medium">Email</th>
                  <th className="py-3 px-4 font-medium">Role</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ip-divider)]">
                {details.members.map((m) => (
                  <tr key={m.id} className="hover:bg-[var(--ip-bg-secondary)]/60">
                    <td className="py-3 px-4 font-medium text-[var(--ip-text)]">
                      {m.name || "Team Member"}
                    </td>
                    <td className="py-3 px-4 text-xs text-[var(--ip-text-secondary)]">
                      {m.email}
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant={m.role === "OWNER" || m.role === "ADMIN" ? "ai" : "default"}>
                        {m.role}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="success">Active</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
