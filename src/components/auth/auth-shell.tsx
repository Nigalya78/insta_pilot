"use client";

import React from "react";
import Link from "next/link";
import { InstaPilotLogo } from "@/components/ui/design-system";

interface AuthShellProps {
  title: string;
  subtitle: string;
  switchPrompt: string;
  switchLabel: string;
  switchHref: string;
  children: React.ReactNode;
}

const FEATURES = [
  {
    title: "AI DM Automation in 22+ Languages",
    description:
      "Respond to customer enquiries instantly in English, Hindi, Hinglish, Tamil, and 22 Indian languages.",
    icon: (
      <svg className="h-4 w-4 text-[#833AB4] dark:text-[#D8B4FE]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
      </svg>
    ),
  },
  {
    title: "Live Inventory & Order Capture",
    description:
      "Reserve stock, generate orders directly from DMs, and prevent overselling across variants.",
    icon: (
      <svg className="h-4 w-4 text-[#C13584] dark:text-[#F472B6]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
      </svg>
    ),
  },
  {
    title: "Automated Courier & Tracking",
    description:
      "Book shipments in one click and notify buyers automatically with real-time delivery updates.",
    icon: (
      <svg className="h-4 w-4 text-[#F77737] dark:text-[#FDBA74]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0" />
      </svg>
    ),
  },
];

export function AuthShell({
  title,
  subtitle,
  switchPrompt,
  switchLabel,
  switchHref,
  children,
}: AuthShellProps) {
  return (
    <div className="min-h-screen bg-[var(--ip-bg-secondary)] text-[var(--ip-text)] lg:grid lg:grid-cols-2">
      {/* Left Brand Showcase Panel (Desktop) */}
      <div className="hidden lg:flex lg:flex-col lg:justify-between relative overflow-hidden bg-[var(--ip-bg)] border-r border-[var(--ip-border)] p-12 xl:p-16">
        <div className="ip-brand-gradient absolute inset-x-0 top-0 h-1" />

        <div>
          <Link href="/" className="inline-flex items-center">
            <InstaPilotLogo size="lg" />
          </Link>

          <div className="mt-14 max-w-md">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ip-lavender)] px-3 py-1 text-xs font-semibold text-[#833AB4] dark:text-[#D8B4FE] border border-[#833AB4]/15">
              Instagram Commerce Operating System
            </span>
            <h1 className="mt-5 text-3xl font-semibold tracking-tight text-[var(--ip-text)] leading-tight">
              Turn Instagram DMs into confirmed, shipped orders.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--ip-text-secondary)]">
              Built for high-velocity social sellers. Manage AI replies, product catalogues,
              inventory, and courier dispatches from one unified workspace.
            </p>
          </div>

          <div className="mt-10 space-y-5 max-w-md">
            {FEATURES.map((item) => (
              <div key={item.title} className="flex items-start gap-3.5">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
                  {item.icon}
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--ip-text)]">{item.title}</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--ip-text-secondary)]">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-8 border-t border-[var(--ip-divider)] flex items-center justify-between text-xs text-[var(--ip-text-muted)]">
          <span>InstaPilot Workspace</span>
          <span>Secure multi-tenant platform</span>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex min-h-screen lg:min-h-0 flex-col justify-center px-4 py-10 sm:px-6 lg:px-12 xl:px-16">
        <div className="mx-auto w-full max-w-md">
          {/* Mobile / Tablet Logo */}
          <div className="mb-8 flex justify-center lg:hidden">
            <Link href="/" className="inline-flex items-center">
              <InstaPilotLogo size="lg" />
            </Link>
          </div>

          <div className="bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-2xl p-6 sm:p-8 shadow-[0_1px_3px_rgba(32,33,42,0.05)]">
            <div className="mb-6">
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--ip-text)]">
                {title}
              </h2>
              <p className="mt-1.5 text-sm text-[var(--ip-text-secondary)]">{subtitle}</p>
            </div>

            {children}

            <div className="mt-6 pt-5 border-t border-[var(--ip-divider)] text-center text-sm text-[var(--ip-text-secondary)]">
              {switchPrompt}{" "}
              <Link
                href={switchHref}
                className="font-semibold text-[#833AB4] dark:text-[#D8B4FE] hover:underline"
              >
                {switchLabel}
              </Link>
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-[var(--ip-text-muted)]">
            Protected with encrypted credentials &amp; workspace-level access control.
          </p>
        </div>
      </div>
    </div>
  );
}
