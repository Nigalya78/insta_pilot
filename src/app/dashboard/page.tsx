import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getUserWorkspaces } from "@/lib/tenant/service";
import { CreateWorkspaceDialog } from "@/components/tenant/create-workspace-dialog";
import { AppShell } from "@/components/dashboard/app-shell";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/design-system";
import Link from "next/link";

export const instant = false;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  const { error } = await searchParams;
  const workspaces = await getUserWorkspaces(session.user.id);

  return (
    <AppShell
      workspaces={workspaces}
      user={{ name: session.user.name, email: session.user.email }}
      pageTitle="Workspaces"
    >
      <div className="space-y-6">
        {error === "access_denied" && (
          <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-[#DC2626] text-xs font-medium">
            <strong>Access Denied:</strong> You do not hold verified membership in that business workspace.
          </div>
        )}

        <PageHeader
          title={`Welcome back, ${session.user.name || "Seller"}`}
          description="Select an active workspace below to manage Instagram DMs, AI automation, catalog, and orders."
          actions={
            <>
              {workspaces.length > 0 && (
                <>
                  <Link
                    href={`/dashboard/settings/instagram?workspace=${encodeURIComponent(workspaces[0].slug)}`}
                    className="h-9 px-3.5 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] text-xs font-medium text-[var(--ip-text)] inline-flex items-center transition-colors"
                  >
                    Instagram API
                  </Link>
                  <Link
                    href={`/dashboard/billing?workspace=${encodeURIComponent(workspaces[0].slug)}`}
                    className="h-9 px-3.5 rounded-lg bg-[#833AB4] hover:bg-[#712F9D] text-xs font-medium text-white inline-flex items-center transition-colors shadow-xs"
                  >
                    Subscription Plans
                  </Link>
                </>
              )}
              <CreateWorkspaceDialog />
            </>
          }
        />

        {workspaces.length === 0 ? (
          <EmptyState
            title="No business workspaces created yet"
            description="Create your first business workspace to connect Instagram and automate customer sales."
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/onboarding"
                  className="px-4 py-2 rounded-lg bg-[#833AB4] hover:bg-[#712F9D] text-white text-sm font-medium transition-colors"
                >
                  Start Onboarding Wizard
                </Link>
                <CreateWorkspaceDialog />
              </div>
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {workspaces.map((ws) => (
              <Link key={ws.id} href={`/dashboard/${ws.slug}`} className="group block">
                <Card className="p-5 hover:border-[#833AB4]/50 transition-colors h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-base font-semibold text-[var(--ip-text)] group-hover:text-[#833AB4] transition-colors truncate">
                        {ws.name}
                      </h2>
                      <Badge variant="ai">{ws.role}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-[var(--ip-text-muted)] font-mono">
                      /{ws.slug}
                    </p>
                  </div>

                  <div className="mt-5 pt-3 border-t border-[var(--ip-divider)] flex items-center justify-between text-xs">
                    <span className="text-[var(--ip-text-secondary)]">
                      {ws.category.replace("_", " ")}
                    </span>
                    <span className="font-medium text-[#833AB4] group-hover:translate-x-0.5 transition-transform">
                      Open →
                    </span>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
