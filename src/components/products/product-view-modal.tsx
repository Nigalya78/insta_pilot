"use client";

export interface InventoryData {
  id?: string;
  trackingMode: "TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED";
  physicalQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  lowStockThreshold?: number | null;
  allowBackorders?: boolean;
}

export interface VariantData {
  id: string;
  sku: string;
  variantName: string;
  price: string | number;
  compareAtPrice?: string | number | null;
  costPrice?: string | number | null;
  barcode?: string | null;
  isActive: boolean;
  options?: Record<string, unknown> | null;
  inventory?: InventoryData | null;
}

export interface ImageData {
  id: string;
  imageUrl: string;
  altText?: string | null;
  isPrimary: boolean;
  displayOrder: number;
}

export interface ProductData {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  category: string;
  brand?: string | null;
  productType: string;
  status: string;
  attributes?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
  variants: VariantData[];
  images: ImageData[];
  inventory?: InventoryData[];
}

interface ProductViewModalProps {
  product: ProductData | null;
  isOpen: boolean;
  onClose: () => void;
  currency?: string;
}

function formatMoney(amount: string | number | null | undefined, currency = "INR"): string {
  if (amount === null || amount === undefined || amount === "") return "—";
  const num = typeof amount === "number" ? amount : parseFloat(amount);
  if (isNaN(num)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(num);
}

export function ProductViewModal({
  product,
  isOpen,
  onClose,
  currency = "INR",
}: ProductViewModalProps) {
  if (!isOpen || !product) return null;

  const primaryImage = product.images.find((img) => img.isPrimary) || product.images[0];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="flex min-h-full items-center justify-center p-4 text-center sm:p-6">
        <div className="relative transform overflow-hidden rounded-2xl bg-[var(--ip-surface)] text-left shadow-2xl transition-all w-full max-w-3xl border border-[var(--ip-border)]">
          {/* Header */}
          <div className="bg-[var(--ip-bg-secondary)] px-6 py-5 border-b border-[var(--ip-border)] flex items-start justify-between">
            <div className="space-y-1">
              <div className="flex items-center space-x-2.5">
                <h3 className="text-xl font-bold text-[var(--ip-text)]">
                  {product.name}
                </h3>
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                    product.status === "ACTIVE"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : product.status === "DRAFT"
                      ? "bg-amber-50 text-amber-700 border border-amber-200"
                      : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] border border-[var(--ip-border)]"
                  }`}
                >
                  {product.status}
                </span>
              </div>
              <p className="text-xs text-[var(--ip-text-secondary)] font-mono">
                Slug: /{product.slug} | ID: {product.id}
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-[var(--ip-text-muted)] hover:text-[var(--ip-text-secondary)] hover:bg-[var(--ip-border)]/60 transition"
              aria-label="Close dialog"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Body */}
          <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
            {/* Top Grid: Images + Overview */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Image Preview */}
              <div className="space-y-2">
                <div className="aspect-square rounded-xl bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] overflow-hidden flex items-center justify-center">
                  {primaryImage ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={primaryImage.imageUrl}
                      alt={primaryImage.altText || product.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-[var(--ip-text-muted)] flex flex-col items-center">
                      <svg className="w-12 h-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      <span className="text-xs mt-1">No Image</span>
                    </div>
                  )}
                </div>

                {/* Additional Images Thumbnails */}
                {product.images.length > 1 && (
                  <div className="flex space-x-2 overflow-x-auto py-1">
                    {product.images.map((img) => (
                      <div
                        key={img.id}
                        className="w-12 h-12 rounded-lg border border-[var(--ip-border)] overflow-hidden shrink-0"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.imageUrl}
                          alt={img.altText || ""}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Product Info */}
              <div className="md:col-span-2 space-y-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div className="bg-[var(--ip-bg-secondary)] p-3 rounded-lg border border-[var(--ip-divider)]">
                    <span className="text-xs text-[var(--ip-text-secondary)] font-medium block">Category</span>
                    <span className="font-semibold text-[var(--ip-text)]">{product.category}</span>
                  </div>
                  <div className="bg-[var(--ip-bg-secondary)] p-3 rounded-lg border border-[var(--ip-divider)]">
                    <span className="text-xs text-[var(--ip-text-secondary)] font-medium block">Product Type</span>
                    <span className="font-semibold text-[var(--ip-text)]">{product.productType}</span>
                  </div>
                  <div className="bg-[var(--ip-bg-secondary)] p-3 rounded-lg border border-[var(--ip-divider)]">
                    <span className="text-xs text-[var(--ip-text-secondary)] font-medium block">Brand</span>
                    <span className="font-semibold text-[var(--ip-text)]">{product.brand || "—"}</span>
                  </div>
                  <div className="bg-[var(--ip-bg-secondary)] p-3 rounded-lg border border-[var(--ip-divider)]">
                    <span className="text-xs text-[var(--ip-text-secondary)] font-medium block">Total Variants</span>
                    <span className="font-semibold text-[var(--ip-text)]">{product.variants.length}</span>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1">
                    Description
                  </h4>
                  <p className="text-sm text-[var(--ip-text-secondary)] bg-[var(--ip-bg-secondary)] p-3.5 rounded-lg border border-[var(--ip-divider)] leading-relaxed">
                    {product.description || "No description provided."}
                  </p>
                </div>
              </div>
            </div>

            {/* Variants Section */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-[var(--ip-text)] flex items-center justify-between">
                <span>Product Variants ({product.variants.length})</span>
              </h4>

              {product.variants.length === 0 ? (
                <p className="text-xs text-[var(--ip-text-secondary)] italic">No variants configured for this product.</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[var(--ip-border)]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[var(--ip-bg-secondary)] border-b border-[var(--ip-border)] font-semibold text-[var(--ip-text-secondary)]">
                      <tr>
                        <th className="py-2.5 px-3">SKU</th>
                        <th className="py-2.5 px-3">Variant Name</th>
                        <th className="py-2.5 px-3">Price</th>
                        <th className="py-2.5 px-3">Compare At</th>
                        <th className="py-2.5 px-3">Stock (Available)</th>
                        <th className="py-2.5 px-3">Stock Status</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--ip-divider)]">
                      {product.variants.map((v) => (
                        <tr key={v.id} className="hover:bg-[var(--ip-bg-secondary)]/50">
                          <td className="py-2.5 px-3 font-mono font-medium text-[var(--ip-text)]">
                            {v.sku}
                          </td>
                          <td className="py-2.5 px-3 text-[var(--ip-text-secondary)] font-medium">
                            {v.variantName}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[var(--ip-text)]">
                            {formatMoney(v.price, currency)}
                          </td>
                          <td className="py-2.5 px-3 text-[var(--ip-text-secondary)] line-through">
                            {formatMoney(v.compareAtPrice, currency)}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-[var(--ip-text)]">
                            {(() => {
                              const inv = v.inventory;
                              if (!inv) return "—";
                              if (inv.trackingMode === "MADE_TO_ORDER") return "On demand";
                              if (inv.trackingMode === "NOT_TRACKED") return "Unlimited";
                              const avail =
                                inv.availableQuantity ??
                                Math.max(0, inv.physicalQuantity - (inv.reservedQuantity ?? 0));
                              return `${avail} units`;
                            })()}
                          </td>
                          <td className="py-2.5 px-3">
                            {(() => {
                              const inv = v.inventory;
                              if (!inv) {
                                return (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]">
                                    Not tracked
                                  </span>
                                );
                              }
                              if (inv.trackingMode === "MADE_TO_ORDER") {
                                return (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--ip-lavender)] text-[#833AB4] border border-[#833AB4]/25">
                                    Made to order
                                  </span>
                                );
                              }
                              if (inv.trackingMode === "NOT_TRACKED") {
                                return (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] border border-[var(--ip-border)]">
                                    Stock tracking disabled
                                  </span>
                                );
                              }
                              const avail =
                                inv.availableQuantity ??
                                Math.max(0, inv.physicalQuantity - (inv.reservedQuantity ?? 0));
                              const thresh = inv.lowStockThreshold ?? 5;
                              if (avail <= 0) {
                                return (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                    Out of stock
                                  </span>
                                );
                              }
                              if (avail <= thresh) {
                                return (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                    Low stock ({avail})
                                  </span>
                                );
                              }
                              return (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  In stock ({avail})
                                </span>
                              );
                            })()}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                v.isActive
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]"
                              }`}
                            >
                              {v.isActive ? "Active" : "Inactive"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Timestamps */}
            <div className="pt-2 border-t border-[var(--ip-divider)] text-xs text-[var(--ip-text-muted)] flex flex-col sm:flex-row justify-between gap-1">
              <span>Created: {new Date(product.createdAt).toLocaleString()}</span>
              <span>Last Updated: {new Date(product.updatedAt).toLocaleString()}</span>
            </div>
          </div>

          {/* Footer */}
          <div className="bg-[var(--ip-bg-secondary)] px-6 py-4 border-t border-[var(--ip-border)] flex justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg hover:bg-[var(--ip-bg-secondary)] transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

