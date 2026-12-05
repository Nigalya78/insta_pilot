"use client";

import React from "react";
import Link from "next/link";
import { WorkspaceSwitcher, type WorkspaceOption } from "@/components/tenant/workspace-switcher";
import { CreateWorkspaceDialog } from "@/components/tenant/create-workspace-dialog";
import { useTheme } from "@/components/theme/theme-provider";

interface DashboardHeaderProps {
  workspaces: WorkspaceOption[];
  currentSlug?: string;
  onWorkspaceChange?: (newSlug: string) => void;
  pageTitle?: string;
  onOpenMobileMenu?: () => void;
  user?: {
    name?: string | null;
    email?: string | null;
  };
}

export function DashboardHeader({
  workspaces,
  currentSlug,
  pageTitle,
  onOpenMobileMenu,
  user,
}: DashboardHeaderProps) {
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-30 bg-[var(--ip-surface)]/95 backdrop-blur-xs border-b border-[var(--ip-border)]">
      <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-lg text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)] hover:bg-[var(--ip-bg-secondary)] transition-colors"
            aria-label="Open navigation menu"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          {pageTitle && (
            <span className="hidden md:inline-block text-sm font-semibold text-[var(--ip-text)] truncate">
              {pageTitle}
            </span>
          )}

          {pageTitle && (
            <span className="hidden md:inline-block h-4 w-px bg-[var(--ip-border)]" />
          )}

          <WorkspaceSwitcher workspaces={workspaces} currentSlug={currentSlug} />
        </div>

        <div className="flex items-center gap-2.5">
          <CreateWorkspaceDialog />

          {/* Inbox / Notification quick link */}
          <Link
            href="/dashboard/inbox"
            className="p-2 rounded-lg border border-[var(--ip-border)] text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)] hover:bg-[var(--ip-bg-secondary)] transition-colors"
            title="Open Inbox"
            aria-label="Open Inbox"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
          </Link>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg border border-[var(--ip-border)] text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)] hover:bg-[var(--ip-bg-secondary)] transition-colors cursor-pointer"
            title={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
            aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
          >
            {resolvedTheme === "dark" ? (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
              </svg>
            )}
          </button>

          {/* Profile Avatar */}
          <Link
            href={currentSlug ? `/dashboard/settings?workspace=${encodeURIComponent(currentSlug)}` : "/dashboard/settings"}
            className="hidden sm:flex items-center gap-2 pl-2 pr-3 py-1 rounded-full border border-[var(--ip-border)] hover:bg-[var(--ip-bg-secondary)] transition-colors"
            title="Profile & Settings"
          >
            <span className="w-6 h-6 rounded-full bg-[var(--ip-lavender)] text-[#833AB4] text-xs font-semibold flex items-center justify-center">
              {user?.name ? user.name.charAt(0).toUpperCase() : "U"}
            </span>
            <span className="text-xs font-medium text-[var(--ip-text)] max-w-[110px] truncate">
              {user?.name || "Account"}
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
