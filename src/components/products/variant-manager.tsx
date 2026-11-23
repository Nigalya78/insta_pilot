"use client";

import { useState, useMemo } from "react";
import { type ProductVariantInput } from "@/lib/product/validation";

export interface OptionDimension {
  name: string;
  values: string[];
}

interface VariantManagerProps {
  variants: ProductVariantInput[];
  onChange: (variants: ProductVariantInput[]) => void;
  productSlug?: string;
  category?: string;
  currency?: string;
}

export function VariantManager({
  variants,
  onChange,
  productSlug = "product",
  category = "CLOTHING",
  currency = "INR",
}: VariantManagerProps) {
  // Option dimensions configuration (e.g., Size: S, M, L; Colour: Blue, Black)
  const [options, setOptions] = useState<OptionDimension[]>([]);
  const [newOptionName, setNewOptionName] = useState("");

  // Combination generator confirmation modal
  const [previewCombinations, setPreviewCombinations] = useState<ProductVariantInput[] | null>(null);
  const [defaultComboPrice, setDefaultComboPrice] = useState<string>("799");
  const [defaultComboStock, setDefaultComboStock] = useState<string>("10");

  // Manual single variant modal
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualSku, setManualSku] = useState("");
  const [manualPrice, setManualPrice] = useState("799");
  const [manualComparePrice, setManualComparePrice] = useState("");
  const [manualCostPrice, setManualCostPrice] = useState("");
  const [manualTrackingMode, setManualTrackingMode] = useState<
    "TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED"
  >("TRACK_QUANTITY");
  const [manualStock, setManualStock] = useState("10");
  const [manualLowStockThreshold, setManualLowStockThreshold] = useState("5");
  const [manualAllowBackorders, setManualAllowBackorders] = useState(false);
  const [manualMtoDuration, setManualMtoDuration] = useState(3);
  const [manualMtoBuffer, setManualMtoBuffer] = useState(0);
  const [manualMtoWeekends, setManualMtoWeekends] = useState(false);
  const [manualMtoApproval, setManualMtoApproval] = useState(false);
  const [manualMtoAccepting, setManualMtoAccepting] = useState(true);
  const [manualOptions, setManualOptions] = useState<Record<string, string>>({});
  const [manualError, setManualError] = useState<string | null>(null);

  // Compute Price Range & Metrics
  const metrics = useMemo(() => {
    const validPrices = variants
      .map((v) => (typeof v.price === "number" ? v.price : parseFloat(v.price)))
      .filter((p) => !isNaN(p) && p >= 0);

    const count = variants.length;
    const totalPhysicalStock = variants.reduce((sum, v) => {
      const mode = v.inventory?.trackingMode ?? "TRACK_QUANTITY";
      if (mode === "TRACK_QUANTITY") {
        return sum + (v.inventory?.physicalQuantity ?? 0);
      }
      return sum;
    }, 0);

    if (validPrices.length === 0) {
      return { count, totalPhysicalStock, minPrice: null, maxPrice: null, isRange: false };
    }

    const min = Math.min(...validPrices);
    const max = Math.max(...validPrices);
    return {
      count,
      totalPhysicalStock,
      minPrice: min,
      maxPrice: max,
      isRange: min !== max,
    };
  }, [variants]);

  const formatMoney = (amount: number | null) => {
    if (amount === null) return "—";
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  // Add Option Dimension
  const addOptionDimension = (suggestedName?: string) => {
    const name = (suggestedName || newOptionName).trim();
    if (!name) return;
    if (options.some((o) => o.name.toLowerCase() === name.toLowerCase())) return;

    setOptions([...options, { name, values: [] }]);
    setNewOptionName("");
  };

  // Add Value to an Option Dimension
  const addValueToOption = (optionIdx: number, val: string) => {
    const clean = val.trim();
    if (!clean) return;

    const updated = [...options];
    if (!updated[optionIdx].values.includes(clean)) {
      updated[optionIdx].values.push(clean);
      setOptions(updated);
    }
  };

  // Remove Value from Option
  const removeValueFromOption = (optionIdx: number, valIdx: number) => {
    const updated = [...options];
    updated[optionIdx].values.splice(valIdx, 1);
    setOptions(updated);
  };

  // Remove Option Dimension
  const removeOptionDimension = (optionIdx: number) => {
    setOptions(options.filter((_, idx) => idx !== optionIdx));
  };

  // Cartesian Product Generation with Confirmation
  const handlePreviewCombinations = () => {
    const validDimensions = options.filter((o) => o.values.length > 0);
    if (validDimensions.length === 0) return;

    const cartesian = (arrays: string[][]): string[][] => {
      return arrays.reduce<string[][]>(
        (acc, curr) => acc.flatMap((a) => curr.map((b) => [...a, b])),
        [[]]
      );
    };

    const valuesMatrix = validDimensions.map((d) => d.values);
    const combinations = cartesian(valuesMatrix);

    const basePrefix = (productSlug || "prod")
      .toUpperCase()
      .slice(0, 8)
      .replace(/[^A-Z0-9]/g, "");

    const parsedStock = Math.max(0, parseInt(defaultComboStock, 10) || 0);

    const generated: ProductVariantInput[] = combinations.map((combo, idx) => {
      const optionMap: Record<string, string> = {};
      validDimensions.forEach((dim, dimIdx) => {
        optionMap[dim.name] = combo[dimIdx];
      });

      const variantName = combo.join(" / ");
      const skuSuffix = combo
        .map((c) => c.toUpperCase().slice(0, 3).replace(/[^A-Z0-9]/g, ""))
        .join("-");
      const sku = `${basePrefix}-${skuSuffix}-${101 + idx}`;

      return {
        sku,
        variantName,
        options: optionMap,
        price: defaultComboPrice || "799",
        compareAtPrice: null,
        costPrice: null,
        barcode: null,
        isActive: true,
        inventory: {
          trackingMode: "TRACK_QUANTITY",
          physicalQuantity: parsedStock,
          lowStockThreshold: 5,
          allowBackorders: false,
          productionDurationDays: 3,
          preparationBufferDays: 0,
          weekendsCountAsWorkingDays: false,
          requiresManualApproval: false,
          isAcceptingOrders: true,
          productionNotes: null,
        },
      };
    });

    setPreviewCombinations(generated);
  };

  // Confirm adding generated combinations to variant list
  const confirmCombinations = () => {
    if (!previewCombinations) return;

    // Filter out SKUs that already exist in current variants
    const existingSkus = new Set(variants.map((v) => v.sku.toUpperCase()));
    const nonColliding = previewCombinations.filter(
      (v) => !existingSkus.has(v.sku.toUpperCase())
    );

    onChange([...variants, ...nonColliding]);
    setPreviewCombinations(null);
  };

  // Manual Variant Addition
  const handleAddManualVariant = () => {
    setManualError(null);
    if (!manualName.trim()) {
      setManualError("Variant name is required");
      return;
    }
    const p = parseFloat(manualPrice);
    if (isNaN(p) || p < 0) {
      setManualError("Valid non-negative price is required");
      return;
    }

    const autoSku =
      manualSku.trim() ||
      `${(productSlug || "VAR").toUpperCase().slice(0, 10)}-${Math.floor(
        1000 + Math.random() * 9000
      )}`;

    if (variants.some((v) => v.sku.toUpperCase() === autoSku.toUpperCase())) {
      setManualError(`SKU '${autoSku}' already exists in this product`);
      return;
    }

    const parsedManualStock =
      manualTrackingMode === "TRACK_QUANTITY"
        ? Math.max(0, parseInt(manualStock, 10) || 0)
        : 0;

    const newVariant: ProductVariantInput = {
      sku: autoSku,
      variantName: manualName.trim(),
      options: manualOptions,
      price: manualPrice,
      compareAtPrice: manualComparePrice.trim() ? manualComparePrice : null,
      costPrice: manualCostPrice.trim() ? manualCostPrice : null,
      barcode: null,
      isActive: true,
      inventory: {
        trackingMode: manualTrackingMode,
        physicalQuantity: parsedManualStock,
        lowStockThreshold: Math.max(0, parseInt(manualLowStockThreshold, 10) || 5),
        allowBackorders: manualAllowBackorders,
        productionDurationDays: manualTrackingMode === "MADE_TO_ORDER" ? Math.max(1, manualMtoDuration) : 3,
        preparationBufferDays: manualTrackingMode === "MADE_TO_ORDER" ? Math.max(0, manualMtoBuffer) : 0,
        weekendsCountAsWorkingDays: manualTrackingMode === "MADE_TO_ORDER" ? manualMtoWeekends : false,
        requiresManualApproval: manualTrackingMode === "MADE_TO_ORDER" ? manualMtoApproval : false,
        isAcceptingOrders: manualTrackingMode === "MADE_TO_ORDER" ? manualMtoAccepting : true,
        productionNotes: null,
      },
    };

    onChange([...variants, newVariant]);
    setManualModalOpen(false);
    setManualName("");
    setManualSku("");
    setManualPrice("799");
    setManualComparePrice("");
    setManualCostPrice("");
    setManualTrackingMode("TRACK_QUANTITY");
    setManualStock("10");
    setManualLowStockThreshold("5");
    setManualAllowBackorders(false);
    setManualOptions({});
  };

  // Update Individual Variant Field
  const updateVariant = (
    index: number,
    field: keyof ProductVariantInput,
    value: unknown
  ) => {
    const updated = [...variants];
    updated[index] = { ...updated[index], [field]: value };
    onChange(updated);
  };

  // Delete Individual Variant
  const removeVariant = (index: number) => {
    onChange(variants.filter((_, idx) => idx !== index));
  };

  // Preset option suggestions based on category
  const suggestedPresets = useMemo(() => {
    const cat = category.toUpperCase();
    if (cat === "CLOTHING") return ["Size", "Colour", "Pattern", "Fit"];
    if (cat === "JEWELLERY") return ["Length", "Plating", "Stone Colour", "Material"];
    if (cat === "FOOD") return ["Weight / Pack Size", "Flavour", "Packaging"];
    if (cat === "BEAUTY") return ["Volume / Size", "Shade", "Skin Concern"];
    return ["Option 1", "Option 2"];
  }, [category]);

  return (
    <div className="space-y-6">
      {/* Metrics Banner */}
      <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-lg border border-blue-200">
            {metrics.count}
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              {metrics.count === 0
                ? "No Variants Configured (Standard Single Product)"
                : metrics.count === 1
                ? "1 Variant Configured"
                : `${metrics.count} Variants Configured`}
            </h4>
            <p className="text-xs text-slate-500">
              Each variant can have independent pricing, compare-at MRP, cost, and SKU.
            </p>
          </div>
        </div>

        {metrics.count > 0 && (
          <div className="flex items-center gap-3">
            <div className="bg-white px-4 py-2.5 rounded-xl border border-slate-200 shadow-2xs text-right">
              <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block">
                Total Stock
              </span>
              <span className="text-base font-extrabold text-blue-600">
                {metrics.totalPhysicalStock} units
              </span>
            </div>
            <div className="bg-white px-4 py-2.5 rounded-xl border border-slate-200 shadow-2xs text-right">
              <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block">
                Selling Price Range
              </span>
              <span className="text-base font-extrabold text-slate-900">
                {metrics.isRange
                  ? `${formatMoney(metrics.minPrice)} – ${formatMoney(metrics.maxPrice)}`
                  : formatMoney(metrics.minPrice)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Option Dimensions Section */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">1. Define Options & Attributes</h3>
            <p className="text-xs text-slate-500">
              Set up dimensions like Size (S, M, L) or Colour (Blue, Black).
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-slate-400">Presets:</span>
            {suggestedPresets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => addOptionDimension(preset)}
                className="px-2.5 py-1 text-xs rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 transition font-medium"
              >
                + {preset}
              </button>
            ))}
          </div>
        </div>

        {/* Existing Dimensions Chips */}
        {options.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            {options.map((option, optIdx) => (
              <div
                key={optIdx}
                className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Option: {option.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeOptionDimension(optIdx)}
                    className="text-xs text-rose-500 hover:text-rose-700 transition"
                  >
                    Remove Option
                  </button>
                </div>

                {/* Values Tags */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {option.values.map((val, valIdx) => (
                    <span
                      key={valIdx}
                      className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-800 shadow-2xs"
                    >
                      {val}
                      <button
                        type="button"
                        onClick={() => removeValueFromOption(optIdx, valIdx)}
                        className="ml-1.5 text-slate-400 hover:text-rose-500"
                      >
                        ×
                      </button>
                    </span>
                  ))}

                  <div className="inline-flex items-center space-x-1">
                    <input
                      type="text"
                      placeholder={`Add ${option.name} value...`}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addValueToOption(optIdx, (e.target as HTMLInputElement).value);
                          (e.target as HTMLInputElement).value = "";
                        }
                      }}
                      className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 w-36"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add New Custom Option Input */}
        <div className="flex items-center space-x-2 pt-1">
          <input
            type="text"
            value={newOptionName}
            onChange={(e) => setNewOptionName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addOptionDimension();
              }
            }}
            placeholder="Add custom option (e.g. Size, Pack Size, Material)..."
            className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
          />
          <button
            type="button"
            onClick={() => addOptionDimension()}
            className="px-4 py-2 bg-slate-900 text-white rounded-xl text-sm font-semibold hover:bg-slate-800 transition"
          >
            Add Option
          </button>
        </div>

        {/* Action: Generate Combinations with confirmation */}
        {options.some((o) => o.values.length > 0) && (
          <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-blue-900 block">
                Ready to generate variant combinations?
              </span>
              <span className="text-[11px] text-blue-700">
                InstaPilot requires your confirmation before creating combinations.
              </span>
            </div>

            <div className="flex items-center space-x-2">
              <div className="flex items-center bg-white border border-blue-200 rounded-lg px-2 py-1">
                <span className="text-[11px] text-slate-400 mr-1 font-semibold">₹</span>
                <input
                  type="number"
                  value={defaultComboPrice}
                  onChange={(e) => setDefaultComboPrice(e.target.value)}
                  placeholder="Price"
                  className="w-16 bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                />
              </div>
              <div className="flex items-center bg-white border border-blue-200 rounded-lg px-2 py-1">
                <span className="text-[11px] text-slate-400 mr-1 font-semibold">Stock</span>
                <input
                  type="number"
                  min="0"
                  value={defaultComboStock}
                  onChange={(e) => setDefaultComboStock(e.target.value)}
                  placeholder="Qty"
                  className="w-14 bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handlePreviewCombinations}
                className="px-3.5 py-1.5 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 shadow-xs transition"
              >
                Preview Combinations
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Modal for Generated Combinations */}
      {previewCombinations && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => setPreviewCombinations(null)}
          />
          <div className="flex min-h-full items-center justify-center p-4">
            <div className="relative transform overflow-hidden rounded-2xl bg-white p-6 text-left shadow-2xl transition-all sm:w-full sm:max-w-xl border border-slate-200 space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Confirm {previewCombinations.length} Variant Combinations
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  The following variants will be added to your catalogue. You can adjust individual prices afterwards.
                </p>
              </div>

              <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                {previewCombinations.map((combo, idx) => (
                  <div
                    key={idx}
                    className="p-3 flex items-center justify-between text-xs hover:bg-slate-50"
                  >
                    <div>
                      <span className="font-bold text-slate-800">{combo.variantName}</span>
                      <span className="font-mono text-slate-400 block text-[10px]">
                        SKU: {combo.sku}
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <span className="font-semibold text-slate-900">
                        ₹{combo.price}
                      </span>
                      <span className="text-slate-500 text-[11px] bg-slate-100 px-2 py-0.5 rounded font-mono">
                        Stock: {combo.inventory?.physicalQuantity ?? 0}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPreviewCombinations(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmCombinations}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 shadow-xs"
                >
                  Add {previewCombinations.length} Variants
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Single Variant Modal */}
      {manualModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => setManualModalOpen(false)}
          />
          <div className="flex min-h-full items-center justify-center p-4">
            <div className="relative transform overflow-hidden rounded-2xl bg-white p-6 text-left shadow-2xl transition-all sm:w-full sm:max-w-lg border border-slate-200 space-y-4">
              <h3 className="text-lg font-bold text-slate-900">Add Individual Variant</h3>

              {manualError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs">
                  {manualError}
                </div>
              )}

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Variant Name (e.g. &quot;Short&quot;, &quot;250g Jar&quot;, &quot;Blue / XL&quot;) *
                  </label>
                  <input
                    type="text"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="Variant name"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      SKU (Stock Keeping Unit)
                    </label>
                    <input
                      type="text"
                      value={manualSku}
                      onChange={(e) => setManualSku(e.target.value.toUpperCase())}
                      placeholder="Auto-generated if blank"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Price (₹) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={manualPrice}
                      onChange={(e) => setManualPrice(e.target.value)}
                      placeholder="799"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Compare-at Price (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={manualComparePrice}
                      onChange={(e) => setManualComparePrice(e.target.value)}
                      placeholder="Optional MRP"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Cost Price (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={manualCostPrice}
                      onChange={(e) => setManualCostPrice(e.target.value)}
                      placeholder="Optional cost"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                    />
                  </div>
                </div>

                {/* Inventory Stock Configuration */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                    Inventory & Stock Management
                  </span>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tracking Mode
                    </label>
                    <select
                      value={manualTrackingMode}
                      onChange={(e) =>
                        setManualTrackingMode(
                          e.target.value as "TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED"
                        )
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="TRACK_QUANTITY">Track Quantity (Physical Stock)</option>
                      <option value="MADE_TO_ORDER">Made to Order (Prepared on purchase)</option>
                      <option value="NOT_TRACKED">Stock Tracking Disabled</option>
                    </select>
                  </div>

                  {manualTrackingMode === "TRACK_QUANTITY" && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Physical Stock Units *
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={manualStock}
                          onChange={(e) => setManualStock(e.target.value)}
                          placeholder="10"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Low Stock Alert At
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={manualLowStockThreshold}
                          onChange={(e) => setManualLowStockThreshold(e.target.value)}
                          placeholder="5"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  )}

                  {manualTrackingMode === "MADE_TO_ORDER" && (
                    <div className="space-y-3 pt-2 border-t border-slate-200">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Production Duration (Days) *
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="365"
                            value={manualMtoDuration}
                            onChange={(e) => setManualMtoDuration(Math.max(1, parseInt(e.target.value, 10) || 1))}
                            className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Prep Buffer (Days)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="180"
                            value={manualMtoBuffer}
                            onChange={(e) => setManualMtoBuffer(Math.max(0, parseInt(e.target.value, 10) || 0))}
                            className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-1">
                        <label className="flex items-center space-x-2 text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={manualMtoWeekends}
                            onChange={(e) => setManualMtoWeekends(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span className="text-[11px]">Count weekends as working days</span>
                        </label>
                        <label className="flex items-center space-x-2 text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={manualMtoApproval}
                            onChange={(e) => setManualMtoApproval(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span className="text-[11px]">Requires seller approval</span>
                        </label>
                        <label className="flex items-center space-x-2 text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={manualMtoAccepting}
                            onChange={(e) => setManualMtoAccepting(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span className="text-[11px]">Accepting new orders</span>
                        </label>
                      </div>
                    </div>
                  )}

                  {manualTrackingMode === "TRACK_QUANTITY" && (
                    <label className="flex items-center space-x-2 pt-1 text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={manualAllowBackorders}
                        onChange={(e) => setManualAllowBackorders(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-[11px] font-medium">Allow buyers to order when out of stock (Backorders)</span>
                    </label>
                  )}
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddManualVariant}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 shadow-xs"
                >
                  Save Variant
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Variants Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">2. Configured Variants</h3>
            <p className="text-xs text-slate-500">
              Customize prices, compare-at amounts, and SKUs individually.
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => setManualModalOpen(true)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition"
            >
              + Add Single Variant
            </button>
            {variants.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg text-rose-600 hover:bg-rose-50 transition"
              >
                Clear All
              </button>
            )}
          </div>
        </div>

        {variants.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-xs">
            <p className="font-semibold text-slate-700 mb-1">
              No individual variants added
            </p>
            <p>
              This product will function as a standard item with a single price, or you can add variants above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-3">Variant</th>
                  <th className="py-3 px-3">SKU</th>
                  <th className="py-3 px-3 w-28">Price (₹)</th>
                  <th className="py-3 px-3 w-24">MRP (₹)</th>
                  <th className="py-3 px-3 w-24">Cost (₹)</th>
                  <th className="py-3 px-3 w-36">Tracking</th>
                  <th className="py-3 px-3 w-24">Stock</th>
                  <th className="py-3 px-3 w-28">Status</th>
                  <th className="py-3 px-3 text-center w-16">Active</th>
                  <th className="py-3 px-3 text-right w-12">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {variants.map((v, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/60 transition">
                    {/* Variant Name & Options */}
                    <td className="py-3 px-3">
                      <input
                        type="text"
                        value={v.variantName}
                        onChange={(e) => updateVariant(idx, "variantName", e.target.value)}
                        className="font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-none w-full"
                      />
                      {v.options && Object.keys(v.options).length > 0 && (
                        <div className="flex gap-1 mt-1 flex-wrap">
                          {Object.entries(v.options).map(([k, val]) => (
                            <span
                              key={k}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600"
                            >
                              {k}: {String(val)}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* SKU */}
                    <td className="py-3 px-3">
                      <input
                        type="text"
                        value={v.sku}
                        onChange={(e) => updateVariant(idx, "sku", e.target.value.toUpperCase())}
                        className="font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded px-2 py-1 w-full focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </td>

                    {/* Individual Selling Price */}
                    <td className="py-3 px-3">
                      <div className="relative">
                        <span className="absolute left-2 top-1 text-slate-400 font-semibold">₹</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={v.price}
                          onChange={(e) => updateVariant(idx, "price", e.target.value)}
                          className="pl-5 pr-2 py-1 font-bold text-slate-900 bg-white border border-slate-200 rounded w-full focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                    </td>

                    {/* Compare-at Price */}
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={v.compareAtPrice ?? ""}
                        placeholder="—"
                        onChange={(e) => updateVariant(idx, "compareAtPrice", e.target.value || null)}
                        className="px-2 py-1 text-slate-600 bg-slate-50 border border-slate-200 rounded w-full focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </td>

                    {/* Cost Price */}
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={v.costPrice ?? ""}
                        placeholder="—"
                        onChange={(e) => updateVariant(idx, "costPrice", e.target.value || null)}
                        className="px-2 py-1 text-slate-600 bg-slate-50 border border-slate-200 rounded w-full focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </td>

                    {/* Tracking Mode */}
                    <td className="py-3 px-3">
                      <select
                        value={v.inventory?.trackingMode ?? "TRACK_QUANTITY"}
                        onChange={(e) => {
                          const mode = e.target.value as "TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED";
                          updateVariant(idx, "inventory", {
                            trackingMode: mode,
                            physicalQuantity: v.inventory?.physicalQuantity ?? 0,
                            lowStockThreshold: v.inventory?.lowStockThreshold ?? 5,
                            allowBackorders: v.inventory?.allowBackorders ?? false,
                          });
                        }}
                        className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        <option value="TRACK_QUANTITY">Track Quantity</option>
                        <option value="MADE_TO_ORDER">Made to Order</option>
                        <option value="NOT_TRACKED">Not Tracked</option>
                      </select>
                    </td>

                    {/* Physical Stock */}
                    <td className="py-3 px-3">
                      {(v.inventory?.trackingMode ?? "TRACK_QUANTITY") === "MADE_TO_ORDER" ? (
                        <span className="text-[11px] text-indigo-600 font-semibold italic">On demand</span>
                      ) : (v.inventory?.trackingMode ?? "TRACK_QUANTITY") === "NOT_TRACKED" ? (
                        <span className="text-[11px] text-slate-400 font-medium italic">Disabled</span>
                      ) : (
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={v.inventory?.physicalQuantity ?? 0}
                          onChange={(e) => {
                            const q = Math.max(0, parseInt(e.target.value, 10) || 0);
                            updateVariant(idx, "inventory", {
                              trackingMode: v.inventory?.trackingMode ?? "TRACK_QUANTITY",
                              physicalQuantity: q,
                              lowStockThreshold: v.inventory?.lowStockThreshold ?? 5,
                              allowBackorders: v.inventory?.allowBackorders ?? false,
                            });
                          }}
                          className="w-20 px-2 py-1 font-bold text-slate-900 bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      )}
                    </td>

                    {/* Stock Status Badge */}
                    <td className="py-3 px-3">
                      {(() => {
                        const mode = v.inventory?.trackingMode ?? "TRACK_QUANTITY";
                        if (mode === "MADE_TO_ORDER") {
                          return (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              Made to order
                            </span>
                          );
                        }
                        if (mode === "NOT_TRACKED") {
                          return (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                              Tracking disabled
                            </span>
                          );
                        }
                        const qty = v.inventory?.physicalQuantity ?? 0;
                        const threshold = v.inventory?.lowStockThreshold ?? 5;
                        if (qty <= 0) {
                          return (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                              Out of stock
                            </span>
                          );
                        }
                        if (qty <= threshold) {
                          return (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                              Low stock ({qty})
                            </span>
                          );
                        }
                        return (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            In stock ({qty})
                          </span>
                        );
                      })()}
                    </td>

                    {/* Active Toggle */}
                    <td className="py-3 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={v.isActive}
                        onChange={(e) => updateVariant(idx, "isActive", e.target.checked)}
                        className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
                      />
                    </td>

                    {/* Delete Action */}
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => removeVariant(idx)}
                        className="p-1 rounded text-slate-400 hover:text-rose-600 transition"
                        title="Delete variant"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
