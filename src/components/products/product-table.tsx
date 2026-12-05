"use client";

import { type ProductData, type VariantData } from "./product-view-modal";

interface ProductTableProps {
  products: ProductData[];
  currency?: string;
  onViewProduct: (product: ProductData) => void;
  onEditProduct: (product: ProductData) => void;
  onArchiveProduct: (product: ProductData) => void;
}

function calculatePriceRange(variants: VariantData[], currency = "INR"): string {
  if (!variants || variants.length === 0) return "—";

  const prices = variants
    .map((v) => (typeof v.price === "number" ? v.price : parseFloat(v.price as string)))
    .filter((p) => !isNaN(p));

  if (prices.length === 0) return "—";

  const min = Math.min(...prices);
  const max = Math.max(...prices);

  const formatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  });

  if (min === max) {
    return formatter.format(min);
  }

  return `${formatter.format(min)} – ${formatter.format(max)}`;
}

export function ProductTable({
  products,
  currency = "INR",
  onViewProduct,
  onEditProduct,
  onArchiveProduct,
}: ProductTableProps) {
  return (
    <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-[var(--ip-text-secondary)]">
          <thead className="bg-[var(--ip-bg-secondary)]/80 border-b border-[var(--ip-border)] text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
            <tr>
              <th className="py-3.5 px-4 w-14">Image</th>
              <th className="py-3.5 px-4 min-w-[200px]">Product Name</th>
              <th className="py-3.5 px-4">Category</th>
              <th className="py-3.5 px-4">Type</th>
              <th className="py-3.5 px-4 text-center">Variants</th>
              <th className="py-3.5 px-4">Price Range</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4">Last Updated</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ip-divider)]">
            {products.map((product) => {
              const primaryImage = product.images.find((img) => img.isPrimary) || product.images[0];
              const priceRange = calculatePriceRange(product.variants, currency);
              const isArchived = product.status === "ARCHIVED";

              return (
                <tr key={product.id} className="hover:bg-[var(--ip-bg-secondary)]/60 transition group">
                  {/* Thumbnail */}
                  <td className="py-3 px-4">
                    <div className="w-11 h-11 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] overflow-hidden flex items-center justify-center shrink-0">
                      {primaryImage ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={primaryImage.imageUrl}
                          alt={primaryImage.altText || product.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <svg className="w-5 h-5 text-[var(--ip-text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                      )}
                    </div>
                  </td>

                  {/* Product Name & Brand */}
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[var(--ip-text)] group-hover:text-[#833AB4] transition">
                      {product.name}
                    </div>
                    <div className="flex items-center space-x-2 text-xs text-[var(--ip-text-secondary)]">
                      <span className="font-mono text-[var(--ip-text-muted)]">/{product.slug}</span>
                      {product.brand && (
                        <>
                          <span className="text-slate-300">•</span>
                          <span>{product.brand}</span>
                        </>
                      )}
                    </div>
                  </td>

                  {/* Category */}
                  <td className="py-3 px-4">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]">
                      {product.category}
                    </span>
                  </td>

                  {/* Product Type */}
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                        product.productType === "STANDARD"
                          ? "bg-blue-50 text-blue-700 border border-blue-200"
                          : product.productType === "VARIANT"
                          ? "bg-purple-50 text-purple-700 border border-purple-200"
                          : "bg-[var(--ip-lavender)] text-[#833AB4] border border-[#833AB4]/25"
                      }`}
                    >
                      {product.productType === "STANDARD"
                        ? "Standard"
                        : product.productType === "VARIANT"
                        ? "Variant"
                        : "Made to Order"}
                    </span>
                  </td>

                  {/* Variants Count */}
                  <td className="py-3 px-4 text-center">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]">
                      {product.variants.length}
                    </span>
                  </td>

                  {/* Price Range */}
                  <td className="py-3 px-4 font-medium text-[var(--ip-text)] whitespace-nowrap">
                    {priceRange}
                  </td>

                  {/* Status Badge */}
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        product.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : product.status === "DRAFT"
                          ? "bg-amber-50 text-amber-700 border border-amber-200"
                          : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] border border-[var(--ip-border)]"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                          product.status === "ACTIVE"
                            ? "bg-emerald-500"
                            : product.status === "DRAFT"
                            ? "bg-amber-500"
                            : "bg-slate-400"
                        }`}
                      />
                      {product.status === "ACTIVE"
                        ? "Active"
                        : product.status === "DRAFT"
                        ? "Draft"
                        : "Archived"}
                    </span>
                  </td>

                  {/* Last Updated */}
                  <td className="py-3 px-4 text-xs text-[var(--ip-text-secondary)] whitespace-nowrap">
                    {new Date(product.updatedAt).toLocaleDateString("en-IN", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </td>

                  {/* Actions */}
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center space-x-1.5">
                      {/* View Action */}
                      <button
                        onClick={() => onViewProduct(product)}
                        title="View details"
                        className="p-1.5 rounded-lg text-[var(--ip-text-secondary)] hover:text-[#833AB4] hover:bg-blue-50 transition"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      </button>

                      {/* Edit Action */}
                      <button
                        onClick={() => onEditProduct(product)}
                        title="Edit product"
                        className="p-1.5 rounded-lg text-[var(--ip-text-secondary)] hover:text-[#833AB4] hover:bg-[var(--ip-lavender)] transition"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>

                      {/* Archive Action */}
                      <button
                        onClick={() => onArchiveProduct(product)}
                        disabled={isArchived}
                        title={isArchived ? "Already archived" : "Archive product"}
                        className={`p-1.5 rounded-lg transition ${
                          isArchived
                            ? "text-slate-300 cursor-not-allowed"
                            : "text-[var(--ip-text-secondary)] hover:text-rose-600 hover:bg-rose-50"
                        }`}
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

