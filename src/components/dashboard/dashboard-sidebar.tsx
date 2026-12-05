"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { InstaPilotLogo } from "@/components/ui/design-system";
import { LogoutButton } from "@/components/auth/logout-button";

interface DashboardSidebarProps {
  currentWorkspace?: {
    name: string;
    slug: string;
    role?: string;
  };
  user?: {
    name?: string | null;
    email?: string | null;
  };
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  unreadInboxCount?: number;
}

interface NavItem {
  name: string;
  href: string;
  active: boolean;
  badge?: string;
  icon: React.ReactNode;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

export function DashboardSidebar({
  currentWorkspace,
  user,
  mobileOpen = false,
  onMobileClose,
  unreadInboxCount,
}: DashboardSidebarProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  const slug = currentWorkspace?.slug;
  const wsParam = slug ? `?workspace=${encodeURIComponent(slug)}` : "";

  const groups: NavGroup[] = [
    {
      label: "WORKSPACE",
      items: [
        {
          name: "Overview",
          href: slug ? `/dashboard/${slug}` : "/dashboard",
          active:
            pathname === "/dashboard" ||
            (Boolean(slug) && pathname === `/dashboard/${slug}`),
          icon: (
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
          ),
        },
        {
          name: "Inbox",
          href: "/dashboard/inbox",
          active: pathname.startsWith("/dashboard/inbox"),
          badge: unreadInboxCount && unreadInboxCount > 0 ? String(unreadInboxCount) : undefined,
          icon: (
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
            </svg>
          ),
        },
        {
          name: "Orders",
          href: `/dashboard/orders${wsParam}`,
          active: pathname.startsWith("/dashboard/orders"),
          icon: (
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
            </svg>
          ),
        },
        {
          name: "Products",
          href: `/dashboard/products${wsParam}`,
          active: pathname.startsWith("/dashboard/products"),
          icon: (
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
          ),
        },
        {
          name: "Inventory",
          href: `/dashboard/inventory${wsParam}`,
          active: pathname.startsWith("/dashboard/inventory"),
          icon: (
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          ),
        },
        {
          name: "Customers",
          href: `/dashboard/customers${wsParam}`,
          active: pathname.startsWith("/dashboard/customers"),
          icon: (
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197" />
            </svg>
          ),
        },
        {
          name: "Shipments",
          href: `/dashboard/shipments${wsParam}`,
          active: pathname.startsWith("/dashboard/shipments"),
          icon: (
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1" />
            </svg>
          ),
        },
      ],
    },
    {
      label: "AI & INSIGHTS",
      items: [
        {
          name: "AI Assistant",
          href: "/dashboard/settings/ai",
          active: pathname.startsWith("/dashboard/settings/ai"),
          icon: (
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          ),
        },
        {
          name: "Knowledge Base",
          href: "/dashboard/knowledge",
          active: pathname.startsWith("/dashboard/knowledge"),
          icon: (
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          ),
        },
        {
          name: "Analytics",
          href: `/dashboard/analytics${wsParam}`,
          active: pathname.startsWith("/dashboard/analytics"),
          icon: (
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          ),
        },
      ],
    },
    {
      label: "SETTINGS & BILLING",
      items: [
        {
          name: "Instagram API",
          href: "/dashboard/settings/instagram",
          active: pathname.startsWith("/dashboard/settings/instagram"),
          icon: (
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
          ),
        },
        {
          name: "Team",
          href: `/dashboard/team${wsParam}`,
          active: pathname.startsWith("/dashboard/team"),
          icon: (
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          ),
        },
        {
          name: "Subscription",
          href: `/dashboard/billing${wsParam}`,
          active: pathname.startsWith("/dashboard/billing"),
          icon: (
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
          ),
        },
        {
          name: "Settings",
          href: `/dashboard/settings${wsParam}`,
          active: pathname === "/dashboard/settings",
          icon: (
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          ),
        },
      ],
    },
  ];

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs lg:hidden"
          onClick={onMobileClose}
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 ${
          collapsed ? "w-[72px]" : "w-64"
        } bg-[var(--ip-surface)] border-r border-[var(--ip-border)] flex flex-col transition-all duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 border-b border-[var(--ip-divider)] flex items-center justify-between shrink-0">
          <Link
            href={slug ? `/dashboard/${slug}` : "/dashboard"}
            onClick={onMobileClose}
            className="flex items-center min-w-0"
          >
            <InstaPilotLogo size="md" showWordmark={!collapsed} />
          </Link>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 rounded-md text-[var(--ip-text-muted)] hover:text-[var(--ip-text)] hover:bg-[var(--ip-bg-secondary)] transition-colors"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d={collapsed ? "M13 5l7 7-7 7M5 5l7 7-7 7" : "M11 19l-7-7 7-7m8 14l-7-7 7-7"}
              />
            </svg>
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary Navigation">
          {groups.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <p className="px-2.5 mb-1.5 text-[10px] font-semibold tracking-wider uppercase text-[var(--ip-text-muted)]">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={onMobileClose}
                    title={collapsed ? item.name : undefined}
                    className={`group flex items-center ${
                      collapsed ? "justify-center px-2" : "justify-between px-2.5"
                    } py-2 rounded-lg text-[13px] font-medium transition-colors ${
                      item.active
                        ? "bg-[var(--ip-lavender)] text-[#833AB4] dark:text-[#E9D5FF]"
                        : "text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)] hover:bg-[var(--ip-bg-secondary)]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={
                          item.active
                            ? "text-[#833AB4] dark:text-[#D8B4FE]"
                            : "text-[var(--ip-text-muted)] group-hover:text-[var(--ip-text)]"
                        }
                      >
                        {item.icon}
                      </span>
                      {!collapsed && <span className="truncate">{item.name}</span>}
                    </span>

                    {!collapsed && item.badge && (
                      <span className="ml-2 px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-[#E1306C] text-white tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Workspace & User Footer */}
        <div className="p-3 border-t border-[var(--ip-divider)] space-y-2 shrink-0">
          {!collapsed && currentWorkspace && (
            <div className="px-2.5 py-2 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
              <p className="text-xs font-semibold text-[var(--ip-text)] truncate">
                {currentWorkspace.name}
              </p>
              <p className="text-[11px] text-[var(--ip-text-muted)] truncate">
                /{currentWorkspace.slug} {currentWorkspace.role ? `• ${currentWorkspace.role}` : ""}
              </p>
            </div>
          )}

          {!collapsed && user?.email && (
            <div className="flex items-center justify-between px-2 py-1">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--ip-text)] truncate">
                  {user.name || "Seller"}
                </p>
                <p className="text-[11px] text-[var(--ip-text-muted)] truncate">{user.email}</p>
              </div>
              <LogoutButton />
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
