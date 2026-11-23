import { Suspense } from "react";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getUserWorkspaces } from "@/lib/tenant/service";
import { getProductById } from "@/lib/product/service";
import { ProductForm, type InitialProductData } from "@/components/products/product-form";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import Link from "next/link";

export const instant = false;

export default async function EditProductPage({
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

  const { id } = await params;
  const { workspace: querySlug } = await searchParams;
  const workspaces = await getUserWorkspaces(session.user.id);

  const activeSlug =
    querySlug && workspaces.some((w) => w.slug === querySlug)
      ? querySlug
      : workspaces[0]?.slug ?? "";

  const activeWorkspace = workspaces.find((w) => w.slug === activeSlug) || workspaces[0];

  let product: InitialProductData | null = null;
  let fetchError: string | null = null;

  try {
    const raw = await getProductById(session.user.id, activeSlug, id);
    product = {
      id: raw.id,
      name: raw.name,
      slug: raw.slug,
      description: raw.description,
      category: raw.category,
      brand: raw.brand,
      productType: raw.productType,
      status: raw.status,
      attributes: (raw.attributes as Record<string, unknown>) || {},
      inventory: raw.inventory.map((inv) => ({
        id: inv.id,
        variantId: inv.variantId,
        trackingMode: inv.trackingMode,
        physicalQuantity: inv.physicalQuantity,
        reservedQuantity: inv.reservedQuantity,
        availableQuantity: Math.max(0, inv.physicalQuantity - inv.reservedQuantity),
        lowStockThreshold: inv.lowStockThreshold,
        allowBackorders: inv.allowBackorders,
      })),
      variants: raw.variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        variantName: v.variantName,
        price: v.price.toString(),
        compareAtPrice: v.compareAtPrice ? v.compareAtPrice.toString() : null,
        costPrice: v.costPrice ? v.costPrice.toString() : null,
        barcode: v.barcode,
        options: (v.options as Record<string, unknown>) || {},
        inventory: v.inventory
          ? {
              id: v.inventory.id,
              trackingMode: v.inventory.trackingMode,
              physicalQuantity: v.inventory.physicalQuantity,
              reservedQuantity: v.inventory.reservedQuantity,
              availableQuantity: Math.max(0, v.inventory.physicalQuantity - v.inventory.reservedQuantity),
              lowStockThreshold: v.inventory.lowStockThreshold,
              allowBackorders: v.inventory.allowBackorders,
            }
          : null,
      })),
      images: raw.images.map((img) => ({
        id: img.id,
        imageUrl: img.imageUrl,
        altText: img.altText,
        isPrimary: img.isPrimary,
        displayOrder: img.displayOrder,
      })),
    };
  } catch (err) {
    console.error("Failed to load product for editing:", err);
    fetchError = err instanceof Error ? err.message : "Product not found or access denied";
  }

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
          Loading product editor...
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
            {fetchError || !product ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-lg mx-auto shadow-xs">
                <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 mx-auto flex items-center justify-center mb-4">
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <h3 className="text-lg font-bold text-slate-900">Unable to load product</h3>
                <p className="mt-1 text-sm text-slate-500">{fetchError || "Product does not exist"}</p>
                <div className="mt-6">
                  <Link
                    href={`/dashboard/products?workspace=${encodeURIComponent(activeSlug)}`}
                    className="inline-flex items-center px-4 py-2 bg-blue-600 text-white font-semibold text-sm rounded-lg hover:bg-blue-700 transition"
                  >
                    Return to Catalogue
                  </Link>
                </div>
              </div>
            ) : (
              <ProductForm
                mode="edit"
                initialData={product}
                workspaceSlug={activeSlug}
                workspaces={workspaces}
              />
            )}
          </main>
        </div>
      </div>
    </Suspense>
  );
}

