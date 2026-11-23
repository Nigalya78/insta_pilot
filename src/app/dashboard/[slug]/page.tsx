import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { assertTenantAccess, TenantAccessDeniedError } from "@/lib/tenant/context";
import { getUserWorkspaces, getWorkspaceDetails } from "@/lib/tenant/service";
import { LogoutButton } from "@/components/auth/logout-button";
import { WorkspaceSwitcher } from "@/components/tenant/workspace-switcher";
import { CreateWorkspaceDialog } from "@/components/tenant/create-workspace-dialog";
import Link from "next/link";

export const instant = false;

export default async function WorkspaceDashboardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  const { slug } = await params;

  let workspaceData;
  try {
    // Strict server-side verification of tenant membership
    await assertTenantAccess(session.user.id, slug);
    workspaceData = await getWorkspaceDetails(session.user.id, slug);
  } catch (error) {
    if (error instanceof TenantAccessDeniedError) {
      redirect("/dashboard?error=access_denied");
    }
    redirect("/dashboard");
  }

  const allWorkspaces = await getUserWorkspaces(session.user.id);
  const { workspace, currentRole, members } = workspaceData;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Link
              href="/dashboard"
              className="text-xl font-bold tracking-tight text-blue-600 hover:text-blue-700"
            >
              InstaPilot
            </Link>
            <div className="h-5 w-px bg-slate-300" />
            <WorkspaceSwitcher
              workspaces={allWorkspaces}
              currentSlug={workspace.slug}
            />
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

      {/* Main Workspace Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {/* Workspace Overview Banner */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-3">
              <h2 className="text-2xl font-bold text-slate-900">
                {workspace.name}
              </h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-blue-50 text-blue-700 border border-blue-200">
                {workspace.category.replace("_", " ")}
              </span>
              <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                Role: {currentRole}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 font-mono">
              Workspace Identifier: {workspace.id} | Slug: /{workspace.slug}
            </p>
          </div>
          <div className="flex items-center space-x-2 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
            <div className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-slate-600 font-medium">
              Data Isolation Active
            </span>
          </div>
        </div>

        {/* Quick Module Navigation Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href={`/dashboard/products?workspace=${encodeURIComponent(workspace.slug)}`}
            className="p-5 bg-white rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-sm transition group"
          >
            <div className="flex items-center space-x-3 mb-2">
              <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                </svg>
              </div>
              <h3 className="font-bold text-slate-900 group-hover:text-blue-600 transition">
                Product Catalogue
              </h3>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Create and edit products, configure multi-variant options, manage photo galleries, and import bulk records via CSV.
            </p>
          </Link>

          <Link
            href={`/dashboard/inventory?workspace=${encodeURIComponent(workspace.slug)}`}
            className="p-5 bg-white rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-sm transition group"
          >
            <div className="flex items-center space-x-3 mb-2">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                </svg>
              </div>
              <h3 className="font-bold text-slate-900 group-hover:text-emerald-600 transition">
                Inventory & Stock
              </h3>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Monitor on-hand physical stock, manage holds and reservations, inspect audit movements, and resolve low-stock alerts.
            </p>
          </Link>

          <Link
            href="/dashboard/settings/ai"
            className="p-5 bg-white rounded-xl border border-slate-200 hover:border-purple-400 hover:shadow-sm transition group"
          >
            <div className="flex items-center space-x-3 mb-2">
              <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
                <span className="text-lg">🇮🇳</span>
              </div>
              <h3 className="font-bold text-slate-900 group-hover:text-purple-600 transition">
                AI & 22 Languages
              </h3>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Configure business communication language, dashboard UI language, tone, and review customer language analytics.
            </p>
          </Link>

          <Link
            href="/onboarding"
            className="p-5 bg-white rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-sm transition group"
          >
            <div className="flex items-center space-x-3 mb-2">
              <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <h3 className="font-bold text-slate-900 group-hover:text-indigo-600 transition">
                Business Settings & Profile
              </h3>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Configure brand bio, contact details, payment policies, return policies, shipping terms, and onboarding preferences.
            </p>
          </Link>
        </div>

        {/* Tenant Members & Roles Section */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">
                Authorized Team Members
              </h3>
              <p className="text-xs text-slate-500">
                Users with verified membership to this isolated business workspace
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead>
                <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Joined At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {members.map((member) => (
                  <tr key={member.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {member.name}
                      {member.userId === session.user?.id && (
                        <span className="ml-2 text-xs text-blue-600 font-normal">
                          (You)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{member.email}</td>
                    <td className="py-3 px-4">
                      <span className="inline-block px-2 py-0.5 text-xs font-medium rounded bg-slate-100 text-slate-700">
                        {member.role}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500 text-xs">
                      {new Date(member.joinedAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}

