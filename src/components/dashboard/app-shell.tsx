"use client";

import React, { useState } from "react";
import { DashboardSidebar } from "./dashboard-sidebar";
import { DashboardHeader } from "./dashboard-header";
import type { WorkspaceOption } from "@/components/tenant/workspace-switcher";

interface AppShellProps {
  workspaces: WorkspaceOption[];
  currentWorkspace?: {
    name: string;
    slug: string;
    role?: string;
  };
  user?: {
    name?: string | null;
    email?: string | null;
  };
  pageTitle?: string;
  unreadInboxCount?: number;
  children: React.ReactNode;
}

export function AppShell({
  workspaces,
  currentWorkspace,
  user,
  pageTitle,
  unreadInboxCount,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-[var(--ip-bg-secondary)] text-[var(--ip-text)]">
      <DashboardSidebar
        currentWorkspace={currentWorkspace}
        user={user}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        unreadInboxCount={unreadInboxCount}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardHeader
          workspaces={workspaces}
          currentSlug={currentWorkspace?.slug}
          pageTitle={pageTitle}
          onOpenMobileMenu={() => setMobileOpen(true)}
          user={user}
        />
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
