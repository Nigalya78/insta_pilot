"use client";

import { WorkspaceSwitcher, type WorkspaceOption } from "@/components/tenant/workspace-switcher";
import { CreateWorkspaceDialog } from "@/components/tenant/create-workspace-dialog";

interface DashboardHeaderProps {
  workspaces: WorkspaceOption[];
  currentSlug?: string;
  onWorkspaceChange?: (newSlug: string) => void;
  onOpenMobileMenu?: () => void;
  user?: {
    name?: string | null;
    email?: string | null;
  };
}

export function DashboardHeader({
  workspaces,
  currentSlug,
  onOpenMobileMenu,
  user,
}: DashboardHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center space-x-3 sm:space-x-4">
          {/* Mobile hamburger button */}
          <button
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
            aria-label="Open navigation menu"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          {/* Workspace Switcher */}
          <WorkspaceSwitcher workspaces={workspaces} currentSlug={currentSlug} />
        </div>

        <div className="flex items-center space-x-3">
          <CreateWorkspaceDialog />
          {user?.name && (
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium text-slate-800">{user.name}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

