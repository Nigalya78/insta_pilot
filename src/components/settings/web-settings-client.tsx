"use client";

import React from "react";
import Link from "next/link";
import { useTheme, WebThemeMode } from "@/components/theme/theme-provider";
import { Badge, Card, PageHeader } from "@/components/ui/design-system";

export function WebSettingsClient({
  workspace,
  user,
  profile,
}: {
  workspace: { name: string; slug: string; category: string; role: string };
  user: { name?: string | null; email?: string | null };
  profile: {
    businessName: string;
    businessEmail: string | null;
    businessPhone: string | null;
    currency: string;
    timezone: string;
    defaultLanguage: string;
  } | null;
}) {
  const { theme, setTheme } = useTheme();

  const themeOptions: Array<{ id: WebThemeMode; label: string }> = [
    { id: "light", label: "Light (Default)" },
    { id: "dark", label: "Dark" },
    { id: "system", label: "System" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description={`Workspace, appearance, and account preferences for ${workspace.name}`}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--ip-text)]">Workspace Profile</h2>
            <Badge variant="ai">{workspace.role}</Badge>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between py-1.5 border-b border-[var(--ip-divider)]">
              <span className="text-[var(--ip-text-secondary)]">Business Name</span>
              <span className="font-medium text-[var(--ip-text)]">
                {profile?.businessName || workspace.name}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[var(--ip-divider)]">
              <span className="text-[var(--ip-text-secondary)]">Category</span>
              <span className="font-medium text-[var(--ip-text)]">{workspace.category}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[var(--ip-divider)]">
              <span className="text-[var(--ip-text-secondary)]">Currency &amp; Timezone</span>
              <span className="font-medium text-[var(--ip-text)]">
                {profile?.currency || "INR"} • {profile?.timezone || "Asia/Kolkata"}
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-[var(--ip-text-secondary)]">Default Language</span>
              <span className="font-medium text-[var(--ip-text)]">
                {profile?.defaultLanguage || "en"}
              </span>
            </div>
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[var(--ip-text)]">Appearance &amp; Theme</h2>
          <p className="text-xs text-[var(--ip-text-secondary)]">
            Light mode is the default InstaPilot SaaS experience. Choose your preferred theme below.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {themeOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  theme === opt.id
                    ? "bg-[var(--ip-lavender)] border-[#833AB4] text-[#833AB4] dark:text-[#E9D5FF]"
                    : "bg-[var(--ip-surface)] border-[var(--ip-border)] text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-[var(--ip-divider)] space-y-1">
            <p className="text-xs font-medium text-[var(--ip-text)]">Signed-in Account</p>
            <p className="text-xs text-[var(--ip-text-secondary)]">
              {user.name} ({user.email})
            </p>
          </div>
        </Card>
      </div>

      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-[var(--ip-text)]">
            AI &amp; Instagram Configuration
          </h3>
          <p className="text-xs text-[var(--ip-text-secondary)]">
            Configure Gemini auto-replies, languages, and connected Instagram Business accounts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/dashboard/settings/ai"
            className="px-3.5 py-2 rounded-lg bg-[#833AB4] text-white text-xs font-medium hover:bg-[#712F9D] transition-colors"
          >
            AI Control Centre
          </Link>
          <Link
            href="/dashboard/settings/instagram"
            className="px-3.5 py-2 rounded-lg border border-[var(--ip-border)] text-xs font-medium text-[var(--ip-text)] hover:bg-[var(--ip-bg-secondary)] transition-colors"
          >
            Instagram API &amp; Accounts
          </Link>
          <Link
            href={`/dashboard/billing?workspace=${encodeURIComponent(workspace.slug)}`}
            className="px-3.5 py-2 rounded-lg border border-[var(--ip-border)] text-xs font-medium text-[var(--ip-text)] hover:bg-[var(--ip-bg-secondary)] transition-colors"
          >
            Billing &amp; Subscription
          </Link>
        </div>
      </Card>
    </div>
  );
}
