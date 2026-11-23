import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { LogoutButton } from "@/components/auth/logout-button";
import Link from "next/link";

export const instant = false;

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; resume?: string }>;
}) {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login?callbackUrl=/onboarding");
  }

  const { new: isNewWorkspace, resume: resumeSlug } = await searchParams;

  // Fetch user's existing tenant memberships
  const memberships = await prisma.tenantMembership.findMany({
    where: { userId: session.user.id },
    include: {
      tenant: {
        include: {
          profile: true,
          policies: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  // Check for incomplete workspaces
  const incompleteMembership = resumeSlug
    ? memberships.find((m) => m.tenant.slug === resumeSlug && !m.tenant.onboardingCompleted)
    : memberships.find((m) => !m.tenant.onboardingCompleted);

  const completedMembership = memberships.find((m) => m.tenant.onboardingCompleted);

  // If user has already completed onboarding on all workspaces and didn't request a new one, redirect to dashboard
  if (!isNewWorkspace && !incompleteMembership && completedMembership) {
    redirect(`/dashboard/${completedMembership.tenant.slug}`);
  }

  const existingWorkspaceData = !isNewWorkspace && incompleteMembership
    ? {
        slug: incompleteMembership.tenant.slug,
        name: incompleteMembership.tenant.name,
        category: incompleteMembership.tenant.category,
        profile: incompleteMembership.tenant.profile,
        policies: incompleteMembership.tenant.policies,
      }
    : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between">
      {/* Top Navbar */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Link
              href="/dashboard"
              className="text-xl font-bold tracking-tight text-blue-600"
            >
              InstaPilot
            </Link>
            <span className="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-medium">
              Business Onboarding
            </span>
          </div>

          <div className="flex items-center space-x-4">
            <div className="text-right hidden sm:block">
              <p className="text-xs font-semibold text-slate-800">
                {session.user.name}
              </p>
              <p className="text-[11px] text-slate-500">{session.user.email}</p>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>

      {/* Main Wizard Form */}
      <main className="flex-1 py-4 sm:py-8">
        <OnboardingWizard existingWorkspace={existingWorkspaceData} />
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 py-4 bg-white text-center text-xs text-slate-400">
        Step-by-step business workspace setup for InstaPilot AI Sales Assistant.
      </footer>
    </div>
  );
}
