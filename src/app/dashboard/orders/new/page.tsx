import { Suspense } from "react";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getUserWorkspaces } from "@/lib/tenant/service";
import { CreateOrderClient } from "@/components/orders/create-order-client";

export const instant = false;

export default async function NewOrderDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  const { workspace: querySlug } = await searchParams;
  const workspaces = await getUserWorkspaces(session.user.id);

  if (workspaces.length === 0) {
    redirect("/onboarding");
  }

  // Determine active slug
  const activeSlug =
    querySlug && workspaces.some((w) => w.slug === querySlug)
      ? querySlug
      : workspaces[0]?.slug ?? "";

  const activeWorkspace = workspaces.find((w) => w.slug === activeSlug);

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <div className="flex items-center space-x-3 text-slate-500 text-sm">
            <svg
              className="animate-spin h-5 w-5 text-blue-600"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8v8H4z"
              />
            </svg>
            <span>Loading order creator...</span>
          </div>
        </div>
      }
    >
      <CreateOrderClient
        workspaces={workspaces}
        currentSlug={activeSlug}
        userRole={activeWorkspace?.role}
        user={{
          name: session.user.name,
          email: session.user.email,
        }}
      />
    </Suspense>
  );
}

