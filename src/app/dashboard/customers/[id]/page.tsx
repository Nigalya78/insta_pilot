import { Suspense } from "react";
import { auth } from "@/auth";
import { redirect, notFound } from "next/navigation";
import { getUserWorkspaces } from "@/lib/tenant/service";
import { getCustomerById, CustomerNotFoundError } from "@/lib/customer/service";
import { CustomerDetailClient } from "@/components/customers/customer-detail-client";

export const instant = false;

export default async function CustomerDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ workspace?: string }>;
}) {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  const { id: customerId } = await params;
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

  let customer;
  try {
    customer = await getCustomerById(session.user.id, activeSlug, customerId);
  } catch (error) {
    if (error instanceof CustomerNotFoundError) {
      notFound();
    }
    throw error;
  }

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <div className="flex items-center space-x-3 text-slate-500 text-sm">
            <svg className="animate-spin h-5 w-5 text-blue-600" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
            <span>Loading customer profile...</span>
          </div>
        </div>
      }
    >
      <CustomerDetailClient
        workspaces={workspaces}
        currentSlug={activeSlug}
        customerId={customerId}
        initialCustomer={customer}
        user={{
          name: session.user.name,
          email: session.user.email,
        }}
      />
    </Suspense>
  );
}
