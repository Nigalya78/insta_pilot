import { Suspense } from "react";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getUserWorkspaces } from "@/lib/tenant/service";
import { ProductForm } from "@/components/products/product-form";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";

export const instant = false;

export default async function NewProductPage({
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

  const activeSlug =
    querySlug && workspaces.some((w) => w.slug === querySlug)
      ? querySlug
      : workspaces[0]?.slug ?? "";

  const activeWorkspace = workspaces.find((w) => w.slug === activeSlug) || workspaces[0];

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
          Loading product setup...
        </div>
      }
    >
      <div className="min-h-screen bg-slate-50 text-slate-900 flex">
        <DashboardSidebar
          currentWorkspace={activeWorkspace}
          user={{
            name: session.user.name,
            email: session.user.email,
          }}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <DashboardHeader
            workspaces={workspaces}
            currentSlug={activeSlug}
            user={{
              name: session.user.name,
              email: session.user.email,
            }}
          />

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <ProductForm
              mode="create"
              workspaceSlug={activeSlug}
              workspaces={workspaces}
            />
          </main>
        </div>
      </div>
    </Suspense>
  );
}

