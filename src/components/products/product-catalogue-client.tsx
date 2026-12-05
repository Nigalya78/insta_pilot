"use client";

import { useState, useEffect, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { ProductTable } from "./product-table";
import { ProductTableSkeleton } from "./product-table-skeleton";
import { ProductEmptyState } from "./product-empty-state";
import { ProductFilters } from "./product-filters";
import { ProductPagination } from "./product-pagination";
import { ProductViewModal, type ProductData } from "./product-view-modal";
import { ArchiveDialog } from "./archive-dialog";
import { type WorkspaceOption } from "@/components/tenant/workspace-switcher";

interface ProductCatalogueClientProps {
  workspaces: WorkspaceOption[];
  currentSlug: string;
  user: {
    name?: string | null;
    email?: string | null;
  };
}

export function ProductCatalogueClient({
  workspaces,
  currentSlug,
  user,
}: ProductCatalogueClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  // Active Workspace directly derived from URL or initial props
  const activeSlug = searchParams.get("workspace") || currentSlug || (workspaces[0]?.slug ?? "");
  const activeWorkspace = workspaces.find((w) => w.slug === activeSlug) || workspaces[0];

  // Mobile menu state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Filter States
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const limit = 10;

  // Data States
  const [products, setProducts] = useState<ProductData[]>([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal States
  const [viewProduct, setViewProduct] = useState<ProductData | null>(null);
  const [archivingProduct, setArchivingProduct] = useState<ProductData | null>(null);
  const [isArchiving, setIsArchiving] = useState(false);

  // Toast Banner
  const [toast, setToast] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  // Debounce search input (350ms)
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1); // Reset page on new search
    }, 350);

    return () => clearTimeout(handler);
  }, [search]);

  // Fetch Products from real API
  useEffect(() => {
    let ignore = false;

    async function loadProducts() {
      if (!activeSlug) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams();
        params.set("page", page.toString());
        params.set("limit", limit.toString());

        if (debouncedSearch.trim()) {
          params.set("search", debouncedSearch.trim());
        }
        if (category) {
          params.set("category", category);
        }
        if (status) {
          params.set("status", status);
        }

        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(activeSlug)}/products?${params.toString()}`,
          {
            method: "GET",
            headers: { "Content-Type": "application/json" },
            cache: "no-store",
          }
        );

        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(errorData.error || `HTTP error ${res.status}`);
        }

        const data = await res.json();
        if (!ignore) {
          setProducts(data.products || []);
          setPagination(
            data.pagination || {
              total: (data.products || []).length,
              page: 1,
              limit,
              totalPages: 1,
            }
          );
        }
      } catch (err) {
        console.error("Error fetching products:", err);
        if (!ignore) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load products. Please check your workspace connection."
          );
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadProducts();

    return () => {
      ignore = true;
    };
  }, [activeSlug, page, limit, debouncedSearch, category, status, refreshKey]);

  // Handle Workspace Switch
  const handleWorkspaceChange = (newSlug: string) => {
    setPage(1);
    startTransition(() => {
      router.push(`/dashboard/products?workspace=${encodeURIComponent(newSlug)}`);
    });
  };

  // Handle Archive Confirmation
  const handleConfirmArchive = async () => {
    if (!archivingProduct || !activeSlug) return;

    setIsArchiving(true);
    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(activeSlug)}/products/${encodeURIComponent(
          archivingProduct.id
        )}/archive`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        }
      );

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to archive product");
      }

      setToast({
        type: "success",
        message: `Product "${archivingProduct.name}" was successfully archived.`,
      });

      setArchivingProduct(null);
      setRefreshKey((k) => k + 1); // Trigger refresh
    } catch (err) {
      console.error("Archive error:", err);
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Error archiving product.",
      });
    } finally {
      setIsArchiving(false);
    }
  };

  // Reset all filters
  const handleResetFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setCategory("");
    setStatus("");
    setPage(1);
  };

  const isFiltered = Boolean(debouncedSearch || category || status);

  // Extract unique categories from current products or standard list
  const availableCategories = Array.from(
    new Set([
      "CLOTHING",
      "JEWELLERY",
      "FOOD",
      "BEAUTY",
      "OTHER",
      ...products.map((p) => p.category),
    ])
  );

  return (
    <div className="min-h-screen bg-[var(--ip-bg-secondary)] text-[var(--ip-text)] flex">
      {/* 1. Dashboard Sidebar */}
      <DashboardSidebar
        currentWorkspace={activeWorkspace}
        user={user}
        mobileOpen={mobileMenuOpen}
        onMobileClose={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <DashboardHeader
          workspaces={workspaces}
          currentSlug={activeSlug}
          onWorkspaceChange={handleWorkspaceChange}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          user={user}
        />

        {/* Workspace Not Available State */}
        {workspaces.length === 0 ? (
          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] p-12 text-center shadow-xs">
              <h2 className="text-xl font-bold text-[var(--ip-text)]">No Business Workspace Found</h2>
              <p className="mt-2 text-sm text-[var(--ip-text-secondary)] max-w-md mx-auto">
                You must create or join a business workspace before managing products.
              </p>
              <div className="mt-6">
                <button
                  onClick={() => router.push("/onboarding")}
                  className="px-5 py-2.5 rounded-lg bg-[#833AB4] text-white font-medium hover:bg-[#712F9D] transition"
                >
                  Start Business Onboarding
                </button>
              </div>
            </div>
          </main>
        ) : (
          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
            {/* Toast Feedback Banner */}
            {toast && (
              <div
                className={`p-4 rounded-xl border text-sm flex items-center justify-between shadow-xs ${
                  toast.type === "success"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : toast.type === "error"
                    ? "bg-rose-50 border-rose-200 text-rose-800"
                    : "bg-[var(--ip-lavender)] border-[#833AB4]/25 text-blue-800"
                }`}
              >
                <span>{toast.message}</span>
                <button
                  onClick={() => setToast(null)}
                  className="text-xs font-semibold underline ml-4 hover:opacity-80"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Page Header Section: Title, Description & Add Product Button */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--ip-text)]">
                  Products
                </h1>
                <p className="mt-1 text-sm text-[var(--ip-text-secondary)] max-w-2xl">
                  Manage your Instagram merchandise catalogue, variants, pricing, and availability.
                </p>
              </div>

              <div className="flex items-center space-x-3">
                <button
                  onClick={() =>
                    router.push(
                      `/dashboard/products/import?workspace=${encodeURIComponent(activeSlug)}`
                    )
                  }
                  className="inline-flex items-center px-3.5 py-2.5 rounded-lg text-sm font-semibold text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] border border-[var(--ip-border)] hover:bg-[var(--ip-bg-secondary)] shadow-xs transition shrink-0"
                >
                  <svg className="w-4 h-4 mr-2 text-[var(--ip-text-secondary)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                    />
                  </svg>
                  Import CSV
                </button>

                <button
                  onClick={() =>
                    router.push(
                      `/dashboard/products/new?workspace=${encodeURIComponent(activeSlug)}`
                    )
                  }
                  className="inline-flex items-center px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#833AB4] hover:bg-[#712F9D] shadow-sm transition shrink-0"
                >
                  <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Add Product
                </button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <ProductFilters
              search={search}
              onSearchChange={setSearch}
              category={category}
              onCategoryChange={(cat) => {
                setCategory(cat);
                setPage(1);
              }}
              status={status}
              onStatusChange={(st) => {
                setStatus(st);
                setPage(1);
              }}
              categories={availableCategories}
              onReset={handleResetFilters}
              isFiltered={isFiltered}
            />

            {/* Content: Loading Skeleton, Error State, Empty State, or Product Table */}
            {loading ? (
              <ProductTableSkeleton />
            ) : error ? (
              <div className="bg-[var(--ip-surface)] rounded-xl border border-rose-200 p-8 text-center shadow-xs">
                <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 mx-auto flex items-center justify-center mb-3">
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <h3 className="text-base font-bold text-[var(--ip-text)]">Failed to load products</h3>
                <p className="mt-1 text-sm text-rose-600 max-w-md mx-auto">{error}</p>
                <div className="mt-5">
                  <button
                    onClick={() => setRefreshKey((k) => k + 1)}
                    className="inline-flex items-center px-4 py-2 text-sm font-semibold rounded-lg text-white bg-slate-900 hover:bg-slate-800 transition"
                  >
                    Retry Connection
                  </button>
                </div>
              </div>
            ) : products.length === 0 ? (
              <ProductEmptyState
                isFiltered={isFiltered}
                onClearFilters={handleResetFilters}
                onAddProduct={() =>
                  router.push(
                    `/dashboard/products/new?workspace=${encodeURIComponent(activeSlug)}`
                  )
                }
              />
            ) : (
              <div className="space-y-4">
                <ProductTable
                  products={products}
                  onViewProduct={(prod) => setViewProduct(prod)}
                  onEditProduct={(prod) =>
                    router.push(
                      `/dashboard/products/${encodeURIComponent(prod.id)}/edit?workspace=${encodeURIComponent(
                        activeSlug
                      )}`
                    )
                  }
                  onArchiveProduct={(prod) => setArchivingProduct(prod)}
                />

                {/* Pagination */}
                <ProductPagination
                  page={pagination.page}
                  totalPages={pagination.totalPages}
                  total={pagination.total}
                  limit={pagination.limit}
                  onPageChange={(p) => setPage(p)}
                />
              </div>
            )}
          </main>
        )}
      </div>

      {/* Product Details View Modal */}
      <ProductViewModal
        product={viewProduct}
        isOpen={Boolean(viewProduct)}
        onClose={() => setViewProduct(null)}
      />

      {/* Archive Confirmation Dialog */}
      <ArchiveDialog
        isOpen={Boolean(archivingProduct)}
        productName={archivingProduct?.name || ""}
        isArchiving={isArchiving}
        onConfirm={handleConfirmArchive}
        onClose={() => setArchivingProduct(null)}
      />
    </div>
  );
}
