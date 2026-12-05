import Link from "next/link";
import { auth } from "@/auth";
import { InstaPilotLogo } from "@/components/ui/design-system";

export const instant = false;

export default async function Home() {
  const session = await auth();

  return (
    <div className="min-h-screen bg-[var(--ip-bg)] text-[var(--ip-text)] flex flex-col justify-between">
      {/* Top Bar */}
      <nav className="max-w-6xl mx-auto w-full px-6 py-4 flex items-center justify-between border-b border-[var(--ip-divider)]">
        <div className="flex items-center gap-3">
          <InstaPilotLogo size="md" />
          <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--ip-lavender)] text-[#833AB4]">
            AI Commerce Copilot
          </span>
        </div>

        <div className="flex items-center gap-3 text-sm font-medium">
          {session?.user ? (
            <Link
              href="/dashboard"
              className="px-4 py-2 rounded-lg bg-[#833AB4] hover:bg-[#712F9D] text-white transition-colors shadow-xs"
            >
              Open Dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)] px-3 py-2 rounded-lg hover:bg-[var(--ip-bg-secondary)] transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="px-4 py-2 rounded-lg bg-[#833AB4] hover:bg-[#712F9D] text-white transition-colors shadow-xs"
              >
                Get Started
              </Link>
            </>
          )}
        </div>
      </nav>

      {/* Hero */}
      <main className="max-w-5xl mx-auto px-6 py-20 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] text-xs font-medium text-[var(--ip-text-secondary)] mb-6">
          <span className="w-2 h-2 rounded-full ip-brand-gradient" />
          Built for Instagram-first retail brands
        </div>

        <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-[var(--ip-text)] leading-[1.15]">
          Turn Instagram DMs into{" "}
          <span className="ip-brand-gradient-text font-bold">
            verified orders
          </span>{" "}
          automatically
        </h1>

        <p className="mt-5 text-base sm:text-lg text-[var(--ip-text-secondary)] max-w-2xl mx-auto leading-relaxed">
          InstaPilot unifies your Instagram inbox, multilingual Gemini AI assistant, live inventory, orders, and shipments in one clean, multi-tenant workspace.
        </p>

        <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3">
          {session?.user ? (
            <Link
              href="/dashboard"
              className="w-full sm:w-auto px-6 py-3 rounded-lg bg-[#833AB4] hover:bg-[#712F9D] font-medium text-white shadow-xs transition-colors"
            >
              Go to Workspace Dashboard →
            </Link>
          ) : (
            <>
              <Link
                href="/register"
                className="w-full sm:w-auto px-6 py-3 rounded-lg bg-[#833AB4] hover:bg-[#712F9D] font-medium text-white shadow-xs transition-colors"
              >
                Create Free Account
              </Link>
              <Link
                href="/login"
                className="w-full sm:w-auto px-6 py-3 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] font-medium text-[var(--ip-text)] transition-colors"
              >
                Sign In to Account
              </Link>
            </>
          )}
        </div>

        <div className="mt-16 grid grid-cols-1 sm:grid-cols-3 gap-5 text-left">
          <div className="p-5 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)]">
            <h3 className="text-sm font-semibold text-[var(--ip-text)]">
              Context-Aware AI Inbox
            </h3>
            <p className="mt-1.5 text-xs text-[var(--ip-text-secondary)] leading-relaxed">
              Detects 22 Indian languages + English, checks live stock, and hands off seamlessly to human agents.
            </p>
          </div>
          <div className="p-5 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)]">
            <h3 className="text-sm font-semibold text-[var(--ip-text)]">
              Real-Time Inventory &amp; Orders
            </h3>
            <p className="mt-1.5 text-xs text-[var(--ip-text-secondary)] leading-relaxed">
              Variant-level stock reservations, server-side pricing, manual payments, and Shiprocket fulfillment.
            </p>
          </div>
          <div className="p-5 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)]">
            <h3 className="text-sm font-semibold text-[var(--ip-text)]">
              Strict Multi-Tenancy
            </h3>
            <p className="mt-1.5 text-xs text-[var(--ip-text-secondary)] leading-relaxed">
              Isolated workspaces with OWNER, ADMIN, AGENT, and VIEWER roles and encrypted Meta tokens.
            </p>
          </div>
        </div>
      </main>

      <footer className="border-t border-[var(--ip-divider)] py-6 text-center text-xs text-[var(--ip-text-muted)]">
        InstaPilot Commerce Platform
      </footer>
    </div>
  );
}
