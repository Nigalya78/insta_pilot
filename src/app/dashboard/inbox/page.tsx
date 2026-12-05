import { InboxClient } from "@/components/inbox/inbox-client";
import { AppShell } from "@/components/dashboard/app-shell";
import { requireDashboardShellContext } from "@/lib/tenant/shell-context";

export const instant = false;

export default async function InboxPage({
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
      pageTitle="Inbox"
    >
      <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8">
        <InboxClient slug={currentWorkspace.slug} />
      </div>
    </AppShell>
  );
}
