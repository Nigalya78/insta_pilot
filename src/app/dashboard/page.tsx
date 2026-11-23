import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getUserWorkspaces } from "@/lib/tenant/service";
import { LogoutButton } from "@/components/auth/logout-button";
import { CreateWorkspaceDialog } from "@/components/tenant/create-workspace-dialog";
import { WorkspaceSwitcher } from "@/components/tenant/workspace-switcher";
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
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navigation */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <span className="text-xl font-bold tracking-tight text-blue-600">
              InstaPilot
            </span>
            <div className="h-5 w-px bg-slate-300" />
            <WorkspaceSwitcher workspaces={workspaces} />
          </div>
          <div className="flex items-center space-x-4">
            <CreateWorkspaceDialog />
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium text-slate-800">
                {session.user.name}
              </p>
              <p className="text-xs text-slate-500">{session.user.email}</p>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {error === "access_denied" && (
          <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm flex items-center justify-between">
            <span>
              <strong>Access Denied:</strong> You do not hold verified membership in that business workspace.
            </span>
          </div>
        )}

        {/* Welcome Banner */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Welcome back, {session.user.name}!
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Your personal account is authenticated. Manage your business workspaces below.
            </p>
            <div className="mt-3 inline-flex items-center space-x-2 text-xs bg-slate-100 text-slate-700 px-3 py-1.5 rounded-md font-mono">
              <span>User ID:</span>
              <span>{session.user.id}</span>
            </div>
          </div>
          <CreateWorkspaceDialog />
        </div>

        {/* Workspaces Grid */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">
                Your Business Workspaces
              </h3>
              <p className="text-xs text-slate-500">
                Independent businesses where you hold active membership
              </p>
            </div>
          </div>

          {workspaces.length === 0 ? (
            <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-xl">
              <svg
                className="mx-auto h-12 w-12 text-slate-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                />
              </svg>
              <p className="mt-3 text-sm font-medium text-slate-700">
                No business workspaces created yet
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto mb-4">
                Create your first business workspace to begin managing Instagram sales.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link
                  href="/onboarding"
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium shadow-sm transition"
                >
                  🚀 Start Business Onboarding Wizard
                </Link>
                <CreateWorkspaceDialog />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {workspaces.map((w) => (
                <Link
                  key={w.id}
                  href={`/dashboard/${w.slug}`}
                  className="p-5 border border-slate-200 rounded-xl hover:border-blue-400 hover:shadow-sm transition bg-white block"
                >
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h4 className="font-semibold text-slate-900 text-base">
                        {w.name}
                      </h4>
                      <p className="text-xs text-slate-500 font-mono mt-0.5">
                        /{w.slug}
                      </p>
                    </div>
                    <span className="text-xs bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded font-medium">
                      {w.role}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-100">
                    <span className="capitalize">
                      {w.category.toLowerCase().replace("_", " ")}
                    </span>
                    <span>{w.stats.membersCount} member(s)</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
