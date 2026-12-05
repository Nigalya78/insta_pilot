"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ClothingFields,
  JewelleryFields,
  FoodFields,
  BeautyFields,
  OtherFields,
} from "./category-fields";
import { VariantManager } from "./variant-manager";
import { ImageUploader } from "./image-uploader";
import { type ImageData } from "./product-view-modal";
import {
  type CategoryAttributesMap,
  DEFAULT_ATTRIBUTES,
  normalizeCategoryKey,
} from "@/lib/product/attributes";
import { type ProductVariantInput } from "@/lib/product/validation";
import { ProductStatus, ProductType } from "@prisma/client";
import { type WorkspaceOption } from "@/components/tenant/workspace-switcher";
import { calculateEstimatedDates, formatDateInTimezone } from "@/lib/inventory/made-to-order";

export interface InitialProductData {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  category: string;
  brand?: string | null;
  productType: ProductType;
  status: ProductStatus;
  attributes?: Record<string, unknown> | null;
  images?: ImageData[];
  inventory?: Array<{
    id: string;
    variantId: string | null;
    trackingMode: "TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED";
    physicalQuantity: number;
    reservedQuantity: number;
    availableQuantity: number;
    lowStockThreshold?: number | null;
    allowBackorders: boolean;
    productionDurationDays?: number | null;
    preparationBufferDays?: number | null;
    weekendsCountAsWorkingDays?: boolean | null;
    requiresManualApproval?: boolean | null;
    isAcceptingOrders?: boolean | null;
    productionNotes?: string | null;
  }>;
  variants?: Array<{
    id: string;
    sku: string;
    variantName: string;
    price: string | number;
    compareAtPrice?: string | number | null;
    costPrice?: string | number | null;
    barcode?: string | null;
    options?: Record<string, unknown> | null;
    inventory?: {
      id?: string;
      trackingMode: "TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED";
      physicalQuantity: number;
      reservedQuantity?: number;
      availableQuantity?: number;
      lowStockThreshold?: number | null;
      allowBackorders?: boolean;
      productionDurationDays?: number | null;
      preparationBufferDays?: number | null;
      weekendsCountAsWorkingDays?: boolean | null;
      requiresManualApproval?: boolean | null;
      isAcceptingOrders?: boolean | null;
      productionNotes?: string | null;
    } | null;
  }>;
}

interface ProductFormProps {
  mode: "create" | "edit";
  initialData?: InitialProductData;
  workspaceSlug: string;
  workspaces: WorkspaceOption[];
}

const CATEGORY_OPTIONS = [
  {
    key: "CLOTHING",
    name: "Clothing & Apparel",
    icon: "CL",
    description: "Sarees, kurtis, dresses, western wear, and fabrics",
  },
  {
    key: "JEWELLERY",
    name: "Jewellery & Accessories",
    icon: "JW",
    description: "Earrings, necklaces, bangles, rings, and silver items",
  },
  {
    key: "FOOD",
    name: "Food & Packaged Snacks",
    icon: "FD",
    description: "Sweets, homemade snacks, spices, beverages, and bakery",
  },
  {
    key: "BEAUTY",
    name: "Beauty & Personal Care",
    icon: "BT",
    description: "Skincare, cosmetics, hair oils, organic soaps, and serums",
  },
  {
    key: "OTHER",
    name: "Other Merchandise",
    icon: "OT",
    description: "Home decor, handicrafts, candles, stationery, and gifts",
  },
] as const;

export function ProductForm({
  mode,
  initialData,
  workspaceSlug,
}: ProductFormProps) {
  const router = useRouter();

  // Current Step (1: Basic Info, 2: Specifications, 3: Pricing & Variants)
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Common Product Fields
  const [name, setName] = useState(initialData?.name || "");
  const [slug, setSlug] = useState(initialData?.slug || "");
  const [description, setDescription] = useState(initialData?.description || "");
  const [category, setCategory] = useState<keyof CategoryAttributesMap>(
    initialData?.category ? normalizeCategoryKey(initialData.category) : "CLOTHING"
  );
  const [brand, setBrand] = useState(initialData?.brand || "");
  const [productType, setProductType] = useState<ProductType>(
    initialData?.productType || ProductType.STANDARD
  );
  const [status, setStatus] = useState<ProductStatus>(
    initialData?.status || ProductStatus.DRAFT
  );

  // Category Attributes (preserved in state when switching categories)
  const initialCategoryKey = initialData?.category ? normalizeCategoryKey(initialData.category) : "CLOTHING";
  const [attributesState, setAttributesState] = useState<CategoryAttributesMap>(() => {
    const base = { ...DEFAULT_ATTRIBUTES };
    if (initialData?.attributes && typeof initialData.attributes === "object") {
      base[initialCategoryKey] = {
        ...base[initialCategoryKey],
        ...(initialData.attributes as Record<string, unknown>),
      } as never;
    }
    return base;
  });

  // Variant Configuration State
  const initialHasVariants =
    (initialData?.variants && initialData.variants.length > 1) ||
    initialData?.productType === ProductType.VARIANT ||
    false;

  const [hasVariants, setHasVariants] = useState<boolean>(initialHasVariants);

  // Multiple Variants Array
  const [variantsList, setVariantsList] = useState<ProductVariantInput[]>(() => {
    if (initialData?.variants && initialData.variants.length > 0) {
      return initialData.variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        variantName: v.variantName,
        options: v.options ? (v.options as Record<string, unknown>) : {},
        price: v.price.toString(),
        compareAtPrice: v.compareAtPrice ? v.compareAtPrice.toString() : null,
        costPrice: v.costPrice ? v.costPrice.toString() : null,
        barcode: v.barcode || null,
        isActive: true,
        inventory: v.inventory
          ? {
              trackingMode: v.inventory.trackingMode,
              physicalQuantity: v.inventory.physicalQuantity,
              lowStockThreshold: v.inventory.lowStockThreshold ?? 5,
              allowBackorders: v.inventory.allowBackorders ?? false,
              productionDurationDays: v.inventory.productionDurationDays ?? 3,
              preparationBufferDays: v.inventory.preparationBufferDays ?? 0,
              weekendsCountAsWorkingDays: v.inventory.weekendsCountAsWorkingDays ?? false,
              requiresManualApproval: v.inventory.requiresManualApproval ?? false,
              isAcceptingOrders: v.inventory.isAcceptingOrders ?? true,
              productionNotes: v.inventory.productionNotes ?? null,
            }
          : undefined,
      }));
    }
    return [];
  });

  // Images State
  const [images, setImages] = useState<ImageData[]>(initialData?.images || []);

  // Base/Single Price (used when hasVariants is false)
  const primaryVariant = initialData?.variants?.[0];
  const initialInv =
    primaryVariant?.inventory ||
    initialData?.inventory?.find((i) => i.variantId === null) ||
    initialData?.inventory?.[0];

  const [price, setPrice] = useState<string>(
    primaryVariant ? primaryVariant.price.toString() : "799"
  );
  const [compareAtPrice, setCompareAtPrice] = useState<string>(
    primaryVariant?.compareAtPrice ? primaryVariant.compareAtPrice.toString() : ""
  );
  const [costPrice, setCostPrice] = useState<string>(
    primaryVariant?.costPrice ? primaryVariant.costPrice.toString() : ""
  );
  const [sku, setSku] = useState<string>(primaryVariant?.sku || "");
  const [barcode, setBarcode] = useState<string>(primaryVariant?.barcode || "");

  // Simple Product Inventory State (when hasVariants is false)
  const [trackingMode, setTrackingMode] = useState<
    "TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED"
  >(initialInv?.trackingMode || "TRACK_QUANTITY");
  const [physicalQuantity, setPhysicalQuantity] = useState<string>(
    initialInv ? initialInv.physicalQuantity.toString() : "10"
  );
  const [lowStockThreshold, setLowStockThreshold] = useState<string>(
    initialInv?.lowStockThreshold !== undefined && initialInv?.lowStockThreshold !== null
      ? initialInv.lowStockThreshold.toString()
      : "5"
  );
  const [allowBackorders, setAllowBackorders] = useState<boolean>(
    initialInv?.allowBackorders || false
  );

  // Made-to-Order Configuration State
  const [mtoDuration, setMtoDuration] = useState<number>(
    initialInv?.productionDurationDays ?? 3
  );
  const [mtoBuffer, setMtoBuffer] = useState<number>(
    initialInv?.preparationBufferDays ?? 0
  );
  const [mtoWeekends, setMtoWeekends] = useState<boolean>(
    initialInv?.weekendsCountAsWorkingDays ?? false
  );
  const [mtoApproval, setMtoApproval] = useState<boolean>(
    initialInv?.requiresManualApproval ?? false
  );
  const [mtoAccepting, setMtoAccepting] = useState<boolean>(
    initialInv?.isAcceptingOrders ?? true
  );
  const [mtoNotes, setMtoNotes] = useState<string>(
    initialInv?.productionNotes || ""
  );

  // Computed Live Made-to-Order Estimate
  const mtoEstimate = useMemo(() => {
    if (trackingMode !== "MADE_TO_ORDER") return null;
    try {
      return calculateEstimatedDates({
        startDate: new Date(),
        productionDurationDays: Math.max(1, mtoDuration || 1),
        preparationBufferDays: Math.max(0, mtoBuffer || 0),
        weekendsCountAsWorkingDays: mtoWeekends,
        requiresManualApproval: mtoApproval,
        isAcceptingOrders: mtoAccepting,
      });
    } catch {
      return null;
    }
  }, [trackingMode, mtoDuration, mtoBuffer, mtoWeekends, mtoApproval, mtoAccepting]);

  // Form Submission & Error Tracking
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Auto-generate clean slug from name if user hasn't explicitly customized slug
  const handleNameChange = (val: string) => {
    setName(val);
    if (mode === "create" && !slug) {
      const generated = val
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, "")
        .replace(/[\s_-]+/g, "-")
        .replace(/^-+|-+$/g, "");
      setSlug(generated);
    }
  };

  // Step Validation before progressing
  const validateStep = (stepNumber: number): boolean => {
    const errors: Record<string, string> = {};

    if (stepNumber === 1) {
      if (!name.trim()) {
        errors.name = "Product name is required";
      } else if (name.trim().length > 255) {
        errors.name = "Product name must be less than 255 characters";
      }

      if (slug.trim() && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim())) {
        errors.slug = "Slug must contain only lowercase alphanumeric characters and hyphens";
      }
    }

    if (stepNumber === 3) {
      if (hasVariants) {
        if (variantsList.length > 0) {
          const skus = new Set<string>();
          for (let i = 0; i < variantsList.length; i++) {
            const v = variantsList[i];
            const p = parseFloat(v.price as string);
            if (isNaN(p) || p < 0) {
              errors.variants = `Variant "${v.variantName}" must have a valid non-negative price`;
              break;
            }
            if (!v.sku || !v.sku.trim()) {
              errors.variants = `Variant "${v.variantName}" requires a valid SKU`;
              break;
            }
            if (skus.has(v.sku.toUpperCase())) {
              errors.variants = `Duplicate SKU "${v.sku}" found in variants list`;
              break;
            }
            skus.add(v.sku.toUpperCase());
          }
        }
      } else {
        // Single price validation
        if (price.trim()) {
          const num = parseFloat(price);
          if (isNaN(num) || num < 0) {
            errors.price = "Price must be a valid non-negative number";
          }
        }
        if (compareAtPrice.trim()) {
          const num = parseFloat(compareAtPrice);
          if (isNaN(num) || num < 0) {
            errors.compareAtPrice = "Compare-at price must be a valid positive number";
          }
        }
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setServerError(null);
      setCurrentStep((prev) => Math.min(prev + 1, 3));
    }
  };

  const handleBack = () => {
    setServerError(null);
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateStep(1) || !validateStep(3)) {
      setCurrentStep(!validateStep(1) ? 1 : 3);
      return;
    }

    setIsSubmitting(true);
    setServerError(null);
    setFieldErrors({});

    try {
      const activeAttributes = attributesState[category];
      const determinedProductType = hasVariants
        ? ProductType.VARIANT
        : productType === ProductType.VARIANT
        ? ProductType.STANDARD
        : productType;

      if (mode === "create") {
        const payload = {
          name: name.trim(),
          slug: slug.trim() || undefined,
          description: description.trim() || null,
          category,
          brand: brand.trim() || null,
          productType: determinedProductType,
          status,
          attributes: activeAttributes,
          variants: hasVariants && variantsList.length > 0 ? variantsList : undefined,
          price: !hasVariants && price.trim() ? parseFloat(price) : undefined,
          compareAtPrice: !hasVariants && compareAtPrice.trim() ? parseFloat(compareAtPrice) : null,
          costPrice: !hasVariants && costPrice.trim() ? parseFloat(costPrice) : null,
          sku: !hasVariants && sku.trim() ? sku.trim() : null,
          barcode: !hasVariants && barcode.trim() ? barcode.trim() : null,
          inventory: !hasVariants
            ? {
                trackingMode,
                physicalQuantity:
                  trackingMode === "TRACK_QUANTITY"
                    ? Math.max(0, parseInt(physicalQuantity, 10) || 0)
                    : 0,
                lowStockThreshold: Math.max(0, parseInt(lowStockThreshold, 10) || 5),
                allowBackorders,
                productionDurationDays: trackingMode === "MADE_TO_ORDER" ? Math.max(1, mtoDuration) : undefined,
                preparationBufferDays: trackingMode === "MADE_TO_ORDER" ? Math.max(0, mtoBuffer) : undefined,
                weekendsCountAsWorkingDays: trackingMode === "MADE_TO_ORDER" ? mtoWeekends : undefined,
                requiresManualApproval: trackingMode === "MADE_TO_ORDER" ? mtoApproval : undefined,
                isAcceptingOrders: trackingMode === "MADE_TO_ORDER" ? mtoAccepting : undefined,
                productionNotes: trackingMode === "MADE_TO_ORDER" && mtoNotes.trim() ? mtoNotes.trim() : undefined,
              }
            : undefined,
        };

        const res = await fetch(`/api/workspaces/${encodeURIComponent(workspaceSlug)}/products`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        if (!res.ok) {
          if (data.details) {
            const mapped: Record<string, string> = {};
            for (const [k, v] of Object.entries(data.details)) {
              mapped[k] = Array.isArray(v) ? v[0] : String(v);
            }
            setFieldErrors(mapped);
          }
          throw new Error(data.error || "Failed to create product");
        }

        setSuccessBanner("Product and variants created successfully! Redirecting...");
        setTimeout(() => {
          router.push(`/dashboard/products?workspace=${encodeURIComponent(workspaceSlug)}`);
        }, 800);
      } else {
        // Edit Mode
        const singleInventory = {
          trackingMode,
          physicalQuantity:
            trackingMode === "TRACK_QUANTITY"
              ? Math.max(0, parseInt(physicalQuantity, 10) || 0)
              : 0,
          lowStockThreshold: Math.max(0, parseInt(lowStockThreshold, 10) || 5),
          allowBackorders,
          productionDurationDays: trackingMode === "MADE_TO_ORDER" ? Math.max(1, mtoDuration) : undefined,
          preparationBufferDays: trackingMode === "MADE_TO_ORDER" ? Math.max(0, mtoBuffer) : undefined,
          weekendsCountAsWorkingDays: trackingMode === "MADE_TO_ORDER" ? mtoWeekends : undefined,
          requiresManualApproval: trackingMode === "MADE_TO_ORDER" ? mtoApproval : undefined,
          isAcceptingOrders: trackingMode === "MADE_TO_ORDER" ? mtoAccepting : undefined,
          productionNotes: trackingMode === "MADE_TO_ORDER" && mtoNotes.trim() ? mtoNotes.trim() : undefined,
        };

        const payload = {
          name: name.trim(),
          slug: slug.trim() || undefined,
          description: description.trim() || null,
          category,
          brand: brand.trim() || null,
          productType: determinedProductType,
          status,
          attributes: activeAttributes,
          variants: hasVariants
            ? variantsList
            : primaryVariant
            ? [
                {
                  id: primaryVariant.id,
                  sku: sku.trim() || primaryVariant.sku,
                  variantName: primaryVariant.variantName || "Default",
                  price: price.trim() ? price.trim() : primaryVariant.price,
                  compareAtPrice: compareAtPrice.trim() ? compareAtPrice.trim() : null,
                  costPrice: costPrice.trim() ? costPrice.trim() : null,
                  barcode: barcode.trim() ? barcode.trim() : null,
                  isActive: true,
                  inventory: singleInventory,
                },
              ]
            : undefined,
          inventory: !hasVariants ? singleInventory : undefined,
        };

        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(workspaceSlug)}/products/${encodeURIComponent(
            initialData!.id
          )}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );

        const data = await res.json();
        if (!res.ok) {
          if (data.details) {
            const mapped: Record<string, string> = {};
            for (const [k, v] of Object.entries(data.details)) {
              mapped[k] = Array.isArray(v) ? v[0] : String(v);
            }
            setFieldErrors(mapped);
          }
          throw new Error(data.error || "Failed to update product");
        }

        setSuccessBanner("Product and variants updated successfully! Redirecting...");
        setTimeout(() => {
          router.push(`/dashboard/products?workspace=${encodeURIComponent(workspaceSlug)}`);
        }, 800);
      }
    } catch (err) {
      console.error("Submission error:", err);
      setServerError(err instanceof Error ? err.message : "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Breadcrumb & Action Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2 text-sm text-[var(--ip-text-secondary)]">
          <Link
            href={`/dashboard/products?workspace=${encodeURIComponent(workspaceSlug)}`}
            className="hover:text-[#833AB4] transition"
          >
            Products
          </Link>
          <span>/</span>
          <span className="font-semibold text-[var(--ip-text)]">
            {mode === "create" ? "Add New Product" : `Edit: ${initialData?.name}`}
          </span>
        </div>

        <Link
          href={`/dashboard/products?workspace=${encodeURIComponent(workspaceSlug)}`}
          className="text-xs font-semibold text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)] px-3 py-1.5 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] transition"
        >
          Cancel
        </Link>
      </div>

      {/* Success Notification */}
      {successBanner && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-sm font-medium flex items-center space-x-2">
          <svg className="w-5 h-5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          <span>{successBanner}</span>
        </div>
      )}

      {/* Global Server Error Banner */}
      {serverError && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm flex items-start space-x-3">
          <svg className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div>
            <p className="font-semibold">Unable to save product</p>
            <p className="text-xs mt-0.5">{serverError}</p>
          </div>
        </div>
      )}

      {/* Multi-Step Indicator */}
      <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] p-4 shadow-xs">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setCurrentStep(1)}
            className={`flex items-center space-x-2.5 p-2 rounded-lg text-left transition ${
              currentStep === 1
                ? "bg-blue-50 text-blue-700 font-semibold"
                : "text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] font-medium"
            }`}
          >
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                currentStep === 1 ? "bg-[#833AB4] text-white" : "bg-[var(--ip-border)] text-[var(--ip-text-secondary)]"
              }`}
            >
              1
            </span>
            <span className="text-xs sm:text-sm">Basic Info</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (validateStep(1)) setCurrentStep(2);
            }}
            className={`flex items-center space-x-2.5 p-2 rounded-lg text-left transition ${
              currentStep === 2
                ? "bg-blue-50 text-blue-700 font-semibold"
                : "text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] font-medium"
            }`}
          >
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                currentStep === 2 ? "bg-[#833AB4] text-white" : "bg-[var(--ip-border)] text-[var(--ip-text-secondary)]"
              }`}
            >
              2
            </span>
            <span className="text-xs sm:text-sm">Category Specs</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (validateStep(1)) setCurrentStep(3);
            }}
            className={`flex items-center space-x-2.5 p-2 rounded-lg text-left transition ${
              currentStep === 3
                ? "bg-blue-50 text-blue-700 font-semibold"
                : "text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] font-medium"
            }`}
          >
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                currentStep === 3 ? "bg-[#833AB4] text-white" : "bg-[var(--ip-border)] text-[var(--ip-text-secondary)]"
              }`}
            >
              3
            </span>
            <span className="text-xs sm:text-sm">Pricing & Variants</span>
          </button>
        </div>
      </div>

      {/* Main Form Body */}
      <form onSubmit={handleSubmit} className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] shadow-xs overflow-hidden">
        {/* STEP 1: Basic Information */}
        {currentStep === 1 && (
          <div className="p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="text-lg font-bold text-[var(--ip-text)]">General Product Information</h2>
              <p className="text-xs text-[var(--ip-text-secondary)] mt-0.5">
                Provide core merchandise identity and classification details.
              </p>
            </div>

            <div className="space-y-4">
              {/* Product Name */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                  Product Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Cotton Kurti, Gold Plated Necklace, Millet Laddu"
                  className={`w-full px-4 py-2.5 bg-[var(--ip-bg-secondary)] border rounded-xl text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:bg-[var(--ip-surface)] transition ${
                    fieldErrors.name ? "border-rose-400 focus:ring-rose-400" : "border-[var(--ip-border)] focus:ring-[#833AB4]/20"
                  }`}
                />
                {fieldErrors.name && (
                  <p className="text-xs text-rose-600 mt-1">{fieldErrors.name}</p>
                )}
              </div>

              {/* URL Slug */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                  URL Slug (Auto-generated or custom)
                </label>
                <div className="flex rounded-xl shadow-xs">
                  <span className="inline-flex items-center px-3 rounded-l-xl border border-r-0 border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] text-xs font-mono">
                    /{workspaceSlug}/
                  </span>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase())}
                    placeholder="cotton-kurti"
                    className={`flex-1 px-4 py-2.5 bg-[var(--ip-bg-secondary)] border rounded-r-xl text-sm font-mono text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:bg-[var(--ip-surface)] transition ${
                      fieldErrors.slug ? "border-rose-400 focus:ring-rose-400" : "border-[var(--ip-border)] focus:ring-[#833AB4]/20"
                    }`}
                  />
                </div>
                {fieldErrors.slug && (
                  <p className="text-xs text-rose-600 mt-1">{fieldErrors.slug}</p>
                )}
              </div>

              {/* Category Selector Grid */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-2">
                  Business Category <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {CATEGORY_OPTIONS.map((cat) => {
                    const isSelected = category === cat.key;
                    return (
                      <button
                        type="button"
                        key={cat.key}
                        onClick={() => setCategory(cat.key)}
                        className={`p-3.5 rounded-xl border text-left transition flex items-start space-x-3 ${
                          isSelected
                            ? "bg-blue-50/70 border-[#833AB4] ring-2 ring-[#833AB4]/20/20"
                            : "bg-[var(--ip-bg-secondary)]/50 border-[var(--ip-border)] hover:bg-[var(--ip-bg-secondary)]"
                        }`}
                      >
                        <span className="text-2xl shrink-0">{cat.icon}</span>
                        <div>
                          <div className={`text-sm font-semibold ${isSelected ? "text-blue-900" : "text-[var(--ip-text)]"}`}>
                            {cat.name}
                          </div>
                          <div className="text-[11px] text-[var(--ip-text-secondary)] mt-0.5 line-clamp-1">
                            {cat.description}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Brand & Product Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                    Brand / Designer
                  </label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g. Aura Silks"
                    className="w-full px-4 py-2.5 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-xl text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                    Product Classification
                  </label>
                  <select
                    value={productType}
                    onChange={(e) => setProductType(e.target.value as ProductType)}
                    className="w-full px-4 py-2.5 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-xl text-sm text-[var(--ip-text)] font-medium focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
                  >
                    <option value={ProductType.STANDARD}>Standard (Single Item)</option>
                    <option value={ProductType.VARIANT}>Variant Matrix (Sizes / Colors / Packs)</option>
                    <option value={ProductType.MADE_TO_ORDER}>Made to Order / Custom</option>
                  </select>
                </div>
              </div>

              {/* Status */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                  Publishing Status
                </label>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { value: ProductStatus.DRAFT, label: "Draft", desc: "Hidden from store" },
                    { value: ProductStatus.ACTIVE, label: "Active", desc: "Live on Instagram" },
                    { value: ProductStatus.ARCHIVED, label: "Archived", desc: "Discontinued" },
                  ].map((s) => (
                    <button
                      type="button"
                      key={s.value}
                      onClick={() => setStatus(s.value)}
                      className={`p-3 rounded-xl border text-center transition ${
                        status === s.value
                          ? "bg-blue-50 border-blue-600 text-blue-900 font-semibold"
                          : "bg-[var(--ip-bg-secondary)] border-[var(--ip-border)] text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)]"
                      }`}
                    >
                      <div className="text-xs font-bold">{s.label}</div>
                      <div className="text-[10px] text-[var(--ip-text-secondary)]">{s.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                  Product Description
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Tell your buyers about the craftsmanship, styling tips, material texture, and care recommendations..."
                  className="w-full px-4 py-2.5 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-xl text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
                />
              </div>

              {/* Product Media & Image Management */}
              <div className="pt-4 border-t border-[var(--ip-divider)]">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-2">
                  Product Media (Cloudflare R2 Storage)
                </label>
                <ImageUploader
                  productId={initialData?.id}
                  workspaceSlug={workspaceSlug}
                  existingImages={images}
                  variants={variantsList.map((v) => ({
                    id: v.id || v.sku,
                    sku: v.sku,
                    variantName: v.variantName,
                    price: v.price,
                    isActive: v.isActive,
                  }))}
                  onImagesChange={setImages}
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Category-Specific Attributes */}
        {currentStep === 2 && (
          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ip-divider)]">
              <div>
                <h2 className="text-lg font-bold text-[var(--ip-text)]">
                  {CATEGORY_OPTIONS.find((c) => c.key === category)?.name} Specifications
                </h2>
                <p className="text-xs text-[var(--ip-text-secondary)] mt-0.5">
                  Category-specific metadata stored cleanly inside the product attributes JSON object.
                </p>
              </div>
              <span className="text-2xl">
                {CATEGORY_OPTIONS.find((c) => c.key === category)?.icon}
              </span>
            </div>

            {category === "CLOTHING" && (
              <ClothingFields
                attributes={attributesState.CLOTHING}
                onChange={(updated) =>
                  setAttributesState((prev) => ({ ...prev, CLOTHING: updated }))
                }
              />
            )}

            {category === "JEWELLERY" && (
              <JewelleryFields
                attributes={attributesState.JEWELLERY}
                onChange={(updated) =>
                  setAttributesState((prev) => ({ ...prev, JEWELLERY: updated }))
                }
              />
            )}

            {category === "FOOD" && (
              <FoodFields
                attributes={attributesState.FOOD}
                onChange={(updated) =>
                  setAttributesState((prev) => ({ ...prev, FOOD: updated }))
                }
              />
            )}

            {category === "BEAUTY" && (
              <BeautyFields
                attributes={attributesState.BEAUTY}
                onChange={(updated) =>
                  setAttributesState((prev) => ({ ...prev, BEAUTY: updated }))
                }
              />
            )}

            {category === "OTHER" && (
              <OtherFields
                attributes={attributesState.OTHER}
                onChange={(updated) =>
                  setAttributesState((prev) => ({ ...prev, OTHER: updated }))
                }
              />
            )}
          </div>
        )}

        {/* STEP 3: Pricing & Variant Configuration */}
        {currentStep === 3 && (
          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--ip-divider)]">
              <div>
                <h2 className="text-lg font-bold text-[var(--ip-text)]">
                  Pricing & Variant Management
                </h2>
                <p className="text-xs text-[var(--ip-text-secondary)] mt-0.5">
                  Configure whether this product has no variants, a single standard price, or multiple variants with individual pricing.
                </p>
              </div>

              {/* Mode Toggle: Simple Product vs Multiple Variants */}
              <div className="inline-flex rounded-xl p-1 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] shrink-0">
                <button
                  type="button"
                  onClick={() => setHasVariants(false)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    !hasVariants
                      ? "bg-[var(--ip-surface)] text-[var(--ip-text)] shadow-xs"
                      : "text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
                  }`}
                >
                  Simple (Single Price)
                </button>
                <button
                  type="button"
                  onClick={() => setHasVariants(true)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    hasVariants
                      ? "bg-[#833AB4] text-white shadow-xs"
                      : "text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
                  }`}
                >
                  Multiple Variants
                </button>
              </div>
            </div>

            {fieldErrors.variants && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-medium">
                {fieldErrors.variants}
              </div>
            )}

            {/* Case A: Multiple Variants Manager */}
            {hasVariants ? (
              <VariantManager
                variants={variantsList}
                onChange={setVariantsList}
                productSlug={slug || name}
                category={category}
              />
            ) : (
              /* Case B: Simple Single Price Configuration */
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Selling Price */}
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                      Selling Price (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="799.00"
                      className={`w-full px-4 py-2.5 bg-[var(--ip-bg-secondary)] border rounded-xl text-sm font-semibold text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:bg-[var(--ip-surface)] transition ${
                        fieldErrors.price ? "border-rose-400 focus:ring-rose-400" : "border-[var(--ip-border)] focus:ring-[#833AB4]/20"
                      }`}
                    />
                    {fieldErrors.price && (
                      <p className="text-xs text-rose-600 mt-1">{fieldErrors.price}</p>
                    )}
                  </div>

                  {/* Compare-at Price */}
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                      Compare MRP Price (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={compareAtPrice}
                      onChange={(e) => setCompareAtPrice(e.target.value)}
                      placeholder="999.00"
                      className="w-full px-4 py-2.5 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-xl text-sm text-[var(--ip-text-secondary)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
                    />
                    <span className="text-[10px] text-[var(--ip-text-muted)] mt-1 block">Shown crossed out</span>
                  </div>

                  {/* Cost Price */}
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                      Cost per Item (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={costPrice}
                      onChange={(e) => setCostPrice(e.target.value)}
                      placeholder="400.00"
                      className="w-full px-4 py-2.5 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-xl text-sm text-[var(--ip-text-secondary)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
                    />
                    <span className="text-[10px] text-[var(--ip-text-muted)] mt-1 block">Internal margin tracking</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  {/* SKU */}
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                      Base SKU
                    </label>
                    <input
                      type="text"
                      value={sku}
                      onChange={(e) => setSku(e.target.value.toUpperCase())}
                      placeholder="Auto-generated if empty"
                      className="w-full px-4 py-2.5 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-xl text-sm font-mono text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
                    />
                  </div>

                  {/* Barcode */}
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                      Barcode / UPC
                    </label>
                    <input
                      type="text"
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      placeholder="Optional barcode"
                      className="w-full px-4 py-2.5 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-xl text-sm font-mono text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
                    />
                  </div>
                </div>

                {/* Standard Product Inventory & Stock Configuration */}
                <div className="p-4 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-2xl space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ip-text)]">
                        Inventory & Stock Tracking
                      </h4>
                      <p className="text-xs text-[var(--ip-text-secondary)]">
                        Configure physical warehouse stock or mark as made-to-order.
                      </p>
                    </div>

                    {/* Stock Status Badge */}
                    <div>
                      {trackingMode === "MADE_TO_ORDER" ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--ip-lavender)] text-[#833AB4] border border-[#833AB4]/25">
                          Made to order
                        </span>
                      ) : trackingMode === "NOT_TRACKED" ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] border border-[var(--ip-border)]">
                          Stock tracking disabled
                        </span>
                      ) : (parseInt(physicalQuantity, 10) || 0) <= 0 ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          Out of stock
                        </span>
                      ) : (parseInt(physicalQuantity, 10) || 0) <= (parseInt(lowStockThreshold, 10) || 5) ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          Low stock ({physicalQuantity || 0})
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          In stock ({physicalQuantity || 0})
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                    {/* Tracking Mode */}
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                        Tracking Mode
                      </label>
                      <select
                        value={trackingMode}
                        onChange={(e) =>
                          setTrackingMode(
                            e.target.value as "TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED"
                          )
                        }
                        className="w-full px-4 py-2.5 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-xl text-sm font-semibold text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20"
                      >
                        <option value="TRACK_QUANTITY">Track Quantity (Physical Stock)</option>
                        <option value="MADE_TO_ORDER">Made to Order (Prepared on purchase)</option>
                        <option value="NOT_TRACKED">Stock Tracking Disabled</option>
                      </select>
                    </div>

                    {/* Physical Stock */}
                    {trackingMode === "TRACK_QUANTITY" && (
                      <>
                        <div>
                          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                            Physical Stock Units *
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={physicalQuantity}
                            onChange={(e) => setPhysicalQuantity(e.target.value)}
                            placeholder="10"
                            className="w-full px-4 py-2.5 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-xl text-sm font-bold text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                            Low Stock Alert Threshold
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={lowStockThreshold}
                            onChange={(e) => setLowStockThreshold(e.target.value)}
                            placeholder="5"
                            className="w-full px-4 py-2.5 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-xl text-sm text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {/* Made-to-Order Configuration & Live Preview */}
                  {trackingMode === "MADE_TO_ORDER" && (
                    <div className="pt-3 border-t border-[var(--ip-border)] space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                            Production Duration (Days) *
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="365"
                            value={mtoDuration}
                            onChange={(e) => setMtoDuration(Math.max(1, parseInt(e.target.value, 10) || 1))}
                            className="w-full px-4 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-xl text-sm font-bold text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20"
                          />
                          <span className="text-[11px] text-[var(--ip-text-secondary)] mt-1 block">
                            Working or calendar days required to manufacture.
                          </span>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
                            Preparation Buffer (Days)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="180"
                            value={mtoBuffer}
                            onChange={(e) => setMtoBuffer(Math.max(0, parseInt(e.target.value, 10) || 0))}
                            className="w-full px-4 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-xl text-sm font-bold text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20"
                          />
                          <span className="text-[11px] text-[var(--ip-text-secondary)] mt-1 block">
                            Additional staging or packaging buffer prior to dispatch.
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                        <label className="flex items-center space-x-2 text-[var(--ip-text-secondary)] cursor-pointer p-2.5 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)]">
                          <input
                            type="checkbox"
                            checked={mtoWeekends}
                            onChange={(e) => setMtoWeekends(e.target.checked)}
                            className="rounded border-[var(--ip-border)] text-[#833AB4] focus:ring-[#833AB4]/20"
                          />
                          <span className="text-xs font-medium">Count weekends as working days</span>
                        </label>

                        <label className="flex items-center space-x-2 text-[var(--ip-text-secondary)] cursor-pointer p-2.5 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)]">
                          <input
                            type="checkbox"
                            checked={mtoApproval}
                            onChange={(e) => setMtoApproval(e.target.checked)}
                            className="rounded border-[var(--ip-border)] text-[#833AB4] focus:ring-[#833AB4]/20"
                          />
                          <span className="text-xs font-medium">Requires seller manual approval</span>
                        </label>

                        <label className="flex items-center space-x-2 text-[var(--ip-text-secondary)] cursor-pointer p-2.5 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)]">
                          <input
                            type="checkbox"
                            checked={mtoAccepting}
                            onChange={(e) => setMtoAccepting(e.target.checked)}
                            className="rounded border-[var(--ip-border)] text-[#833AB4] focus:ring-[#833AB4]/20"
                          />
                          <span className="text-xs font-medium">Currently accepting orders</span>
                        </label>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1">
                          Production Notes <span className="text-[var(--ip-text-muted)] font-normal">(Optional)</span>
                        </label>
                        <textarea
                          rows={2}
                          placeholder="e.g., Fabric requires pre-shrinking; dispatched via express courier once quality checked."
                          value={mtoNotes}
                          onChange={(e) => setMtoNotes(e.target.value)}
                          className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-xl text-xs text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 resize-none"
                        />
                      </div>

                      {/* Live Estimated Completion Card */}
                      {mtoEstimate && (
                        <div className="p-3.5 rounded-xl bg-[var(--ip-lavender)]/70 border border-[#833AB4]/25 space-y-2">
                          <div className="flex items-center justify-between text-xs font-bold text-indigo-900">
                            <span>Estimated Fulfillment Timeline (Live Preview)</span>
                            <span className="text-[11px] font-normal text-[#833AB4]">
                              Timezone: {mtoEstimate.timezone}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                            <div className="p-2 bg-[var(--ip-surface)] rounded-lg border border-indigo-100">
                              <span className="text-[10px] text-[var(--ip-text-secondary)] block uppercase font-semibold">Production Complete</span>
                              <strong className="text-indigo-950 font-semibold">
                                {formatDateInTimezone(new Date(mtoEstimate.estimatedProductionCompletion), mtoEstimate.timezone)}
                              </strong>
                            </div>
                            <div className="p-2 bg-[var(--ip-surface)] rounded-lg border border-indigo-100">
                              <span className="text-[10px] text-[var(--ip-text-secondary)] block uppercase font-semibold">Ready for Dispatch</span>
                              <strong className="text-emerald-700 font-bold">
                                {formatDateInTimezone(new Date(mtoEstimate.estimatedDispatch), mtoEstimate.timezone)}
                              </strong>
                            </div>
                            <div className="p-2 bg-[var(--ip-surface)] rounded-lg border border-indigo-100 col-span-2 sm:col-span-1">
                              <span className="text-[10px] text-[var(--ip-text-secondary)] block uppercase font-semibold">Customer Delivery</span>
                              <span className="text-[var(--ip-text-secondary)] text-[11px] italic">Courier dependent</span>
                            </div>
                          </div>

                          <p className="text-[11px] text-indigo-800/80 italic">
                            * {mtoEstimate.deliveryDisclaimer}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {trackingMode === "TRACK_QUANTITY" && (
                    <label className="flex items-center space-x-2 pt-2 text-[var(--ip-text-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowBackorders}
                        onChange={(e) => setAllowBackorders(e.target.checked)}
                        className="rounded border-[var(--ip-border)] text-[#833AB4] focus:ring-[#833AB4]/20"
                      />
                      <span className="text-xs font-medium">
                        Allow customers to order when out of stock (Backorders)
                      </span>
                    </label>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer Navigation Buttons */}
        <div className="bg-[var(--ip-bg-secondary)] px-6 py-4 border-t border-[var(--ip-border)] flex items-center justify-between">
          <div>
            {currentStep > 1 && (
              <button
                type="button"
                onClick={handleBack}
                disabled={isSubmitting}
                className="px-4 py-2 text-sm font-semibold text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg hover:bg-[var(--ip-bg-secondary)] disabled:opacity-50 transition"
              >
                Back
              </button>
            )}
          </div>

          <div className="flex items-center space-x-3">
            {currentStep < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#833AB4] hover:bg-[#712F9D] rounded-lg shadow-xs transition"
              >
                Next Step
              </button>
            ) : (
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 text-sm font-semibold text-white bg-[#833AB4] hover:bg-[#712F9D] rounded-lg shadow-sm disabled:opacity-50 transition flex items-center"
              >
                {isSubmitting ? (
                  <>
                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    {mode === "create" ? "Creating Product & Variants..." : "Saving Changes..."}
                  </>
                ) : mode === "create" ? (
                  hasVariants ? `Create Product with ${variantsList.length} Variants` : "Create Product"
                ) : (
                  hasVariants ? `Save Changes (${variantsList.length} Variants)` : "Save Changes"
                )}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
