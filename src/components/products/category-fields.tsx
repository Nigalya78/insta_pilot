"use client";

import { useState } from "react";
import {
  type ClothingAttributes,
  type JewelleryAttributes,
  type FoodAttributes,
  type BeautyAttributes,
  type OtherAttributes,
} from "@/lib/product/attributes";

const POPULAR_SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "Free Size"];
const POPULAR_COLOURS = [
  "Black",
  "White",
  "Red",
  "Blue",
  "Green",
  "Pink",
  "Yellow",
  "Beige",
  "Maroon",
  "Navy Blue",
  "Gold",
  "Silver",
];

interface ClothingFieldsProps {
  attributes: ClothingAttributes;
  onChange: (updated: ClothingAttributes) => void;
}

export function ClothingFields({ attributes, onChange }: ClothingFieldsProps) {
  const [customSize, setCustomSize] = useState("");
  const [customColour, setCustomColour] = useState("");

  const toggleSize = (size: string) => {
    const current = attributes.sizes || [];
    const next = current.includes(size)
      ? current.filter((s) => s !== size)
      : [...current, size];
    onChange({ ...attributes, sizes: next });
  };

  const addCustomSize = () => {
    if (!customSize.trim()) return;
    const size = customSize.trim().toUpperCase();
    if (!attributes.sizes.includes(size)) {
      onChange({ ...attributes, sizes: [...attributes.sizes, size] });
    }
    setCustomSize("");
  };

  const toggleColour = (color: string) => {
    const current = attributes.colours || [];
    const next = current.includes(color)
      ? current.filter((c) => c !== color)
      : [...current, color];
    onChange({ ...attributes, colours: next });
  };

  const addCustomColour = () => {
    if (!customColour.trim()) return;
    const color = customColour.trim();
    if (!attributes.colours.includes(color)) {
      onChange({ ...attributes, colours: [...attributes.colours, color] });
    }
    setCustomColour("");
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Fabric */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
            Fabric / Material
          </label>
          <input
            type="text"
            value={attributes.fabric}
            onChange={(e) => onChange({ ...attributes, fabric: e.target.value })}
            placeholder="e.g. 100% Pure Cotton, Chanderi Silk"
            className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
          />
        </div>

        {/* Fit */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
            Fit Type
          </label>
          <input
            type="text"
            value={attributes.fit}
            onChange={(e) => onChange({ ...attributes, fit: e.target.value })}
            placeholder="e.g. Slim Fit, Relaxed, Oversized"
            className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
          />
        </div>

        {/* Pattern */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
            Pattern / Design
          </label>
          <input
            type="text"
            value={attributes.pattern}
            onChange={(e) => onChange({ ...attributes, pattern: e.target.value })}
            placeholder="e.g. Hand-embroidered, Floral Print, Solid"
            className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
          />
        </div>

        {/* Sleeve Type */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
            Sleeve Type
          </label>
          <input
            type="text"
            value={attributes.sleeveType}
            onChange={(e) => onChange({ ...attributes, sleeveType: e.target.value })}
            placeholder="e.g. 3/4th Sleeves, Sleeveless, Full"
            className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
          />
        </div>
      </div>

      {/* Available Sizes */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-2">
          Available Sizes ({attributes.sizes?.length || 0} selected)
        </label>
        <div className="flex flex-wrap gap-2 mb-2.5">
          {POPULAR_SIZES.map((size) => {
            const isSelected = attributes.sizes?.includes(size);
            return (
              <button
                type="button"
                key={size}
                onClick={() => toggleSize(size)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition border ${
                  isSelected
                    ? "bg-[#833AB4] text-white border-blue-600 shadow-xs"
                    : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] border-[var(--ip-border)] hover:bg-[var(--ip-bg-secondary)]"
                }`}
              >
                {size}
              </button>
            );
          })}
        </div>
        <div className="flex items-center space-x-2 max-w-xs">
          <input
            type="text"
            value={customSize}
            onChange={(e) => setCustomSize(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustomSize();
              }
            }}
            placeholder="Add custom size..."
            className="px-3 py-1.5 text-xs bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg flex-1 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)]"
          />
          <button
            type="button"
            onClick={addCustomSize}
            className="px-3 py-1.5 text-xs font-semibold bg-[var(--ip-border)] hover:bg-slate-300 text-[var(--ip-text)] rounded-lg transition"
          >
            Add
          </button>
        </div>
      </div>

      {/* Available Colours */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-2">
          Available Colours ({attributes.colours?.length || 0} selected)
        </label>
        <div className="flex flex-wrap gap-2 mb-2.5">
          {POPULAR_COLOURS.map((colour) => {
            const isSelected = attributes.colours?.includes(colour);
            return (
              <button
                type="button"
                key={colour}
                onClick={() => toggleColour(colour)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition border ${
                  isSelected
                    ? "bg-[#833AB4] text-white border-blue-600 shadow-xs"
                    : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] border-[var(--ip-border)] hover:bg-[var(--ip-bg-secondary)]"
                }`}
              >
                {colour}
              </button>
            );
          })}
        </div>
        <div className="flex items-center space-x-2 max-w-xs">
          <input
            type="text"
            value={customColour}
            onChange={(e) => setCustomColour(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustomColour();
              }
            }}
            placeholder="Add custom colour..."
            className="px-3 py-1.5 text-xs bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg flex-1 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)]"
          />
          <button
            type="button"
            onClick={addCustomColour}
            className="px-3 py-1.5 text-xs font-semibold bg-[var(--ip-border)] hover:bg-slate-300 text-[var(--ip-text)] rounded-lg transition"
          >
            Add
          </button>
        </div>
      </div>
    </div>
  );
}

interface JewelleryFieldsProps {
  attributes: JewelleryAttributes;
  onChange: (updated: JewelleryAttributes) => void;
}

export function JewelleryFields({ attributes, onChange }: JewelleryFieldsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {/* Material */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
          Base Material
        </label>
        <input
          type="text"
          value={attributes.material}
          onChange={(e) => onChange({ ...attributes, material: e.target.value })}
          placeholder="e.g. 925 Sterling Silver, Brass, Gold"
          className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
        />
      </div>

      {/* Purity */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
          Purity
        </label>
        <input
          type="text"
          value={attributes.purity}
          onChange={(e) => onChange({ ...attributes, purity: e.target.value })}
          placeholder="e.g. 92.5%, 18K Gold, 22K Hallmarked"
          className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
        />
      </div>

      {/* Weight */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
          Item Weight
        </label>
        <input
          type="text"
          value={attributes.weight}
          onChange={(e) => onChange({ ...attributes, weight: e.target.value })}
          placeholder="e.g. 12.4 grams, 2.5 carats"
          className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
        />
      </div>

      {/* Plating */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
          Plating / Finish
        </label>
        <input
          type="text"
          value={attributes.plating}
          onChange={(e) => onChange({ ...attributes, plating: e.target.value })}
          placeholder="e.g. 18K Gold Plated, Rhodium, Oxidised"
          className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
        />
      </div>

      {/* Stone Type */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
          Stone / Gemstone Type
        </label>
        <input
          type="text"
          value={attributes.stoneType}
          onChange={(e) => onChange({ ...attributes, stoneType: e.target.value })}
          placeholder="e.g. Kundan, Cubic Zirconia, Emerald, Pearl"
          className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
        />
      </div>

      {/* Design Style */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
          Design & Aesthetic
        </label>
        <input
          type="text"
          value={attributes.design}
          onChange={(e) => onChange({ ...attributes, design: e.target.value })}
          placeholder="e.g. Temple Jewellery, Modern Minimalist, Bridal"
          className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
        />
      </div>
    </div>
  );
}

interface FoodFieldsProps {
  attributes: FoodAttributes;
  onChange: (updated: FoodAttributes) => void;
}

export function FoodFields({ attributes, onChange }: FoodFieldsProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Flavour */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
            Flavour / Taste
          </label>
          <input
            type="text"
            value={attributes.flavour}
            onChange={(e) => onChange({ ...attributes, flavour: e.target.value })}
            placeholder="e.g. Spicy Masala, Salted, Roasted Garlic"
            className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
          />
        </div>

        {/* Weight */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
            Net Weight / Pack Size
          </label>
          <input
            type="text"
            value={attributes.weight}
            onChange={(e) => onChange({ ...attributes, weight: e.target.value })}
            placeholder="e.g. 250g, 500g pouch, 1 kg box"
            className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
          />
        </div>

        {/* Shelf Life */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
            Shelf Life
          </label>
          <input
            type="text"
            value={attributes.shelfLife}
            onChange={(e) => onChange({ ...attributes, shelfLife: e.target.value })}
            placeholder="e.g. 6 Months from packaging, 90 Days"
            className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
          />
        </div>

        {/* Expiry Info */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
            Storage & Expiry Instructions
          </label>
          <input
            type="text"
            value={attributes.expiryInfo}
            onChange={(e) => onChange({ ...attributes, expiryInfo: e.target.value })}
            placeholder="e.g. Store in an airtight container in a cool place"
            className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
          />
        </div>
      </div>

      {/* Ingredients */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
          Key Ingredients
        </label>
        <textarea
          rows={3}
          value={attributes.ingredients}
          onChange={(e) => onChange({ ...attributes, ingredients: e.target.value })}
          placeholder="e.g. Whole Wheat Flour, Cold-pressed Mustard Oil, Fenugreek Leaves, Himalayan Pink Salt, Turmeric"
          className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
        />
      </div>
    </div>
  );
}

interface BeautyFieldsProps {
  attributes: BeautyAttributes;
  onChange: (updated: BeautyAttributes) => void;
}

export function BeautyFields({ attributes, onChange }: BeautyFieldsProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Product Type */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
            Cosmetic / Formulation Type
          </label>
          <input
            type="text"
            value={attributes.productType}
            onChange={(e) => onChange({ ...attributes, productType: e.target.value })}
            placeholder="e.g. Face Serum, Gel Cleanser, Lip Balm"
            className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
          />
        </div>

        {/* Skin Type */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
            Skin / Hair Type Compatibility
          </label>
          <input
            type="text"
            value={attributes.skinType}
            onChange={(e) => onChange({ ...attributes, skinType: e.target.value })}
            placeholder="e.g. All Skin Types, Oily, Sensitive"
            className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
          />
        </div>

        {/* Net Quantity */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
            Net Quantity / Volume
          </label>
          <input
            type="text"
            value={attributes.netQuantity}
            onChange={(e) => onChange({ ...attributes, netQuantity: e.target.value })}
            placeholder="e.g. 30ml / 1.0 fl. oz, 50g"
            className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
          />
        </div>

        {/* Key Ingredients */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
            Active Ingredients
          </label>
          <input
            type="text"
            value={attributes.keyIngredients}
            onChange={(e) => onChange({ ...attributes, keyIngredients: e.target.value })}
            placeholder="e.g. 2% Salicylic Acid, Centella Asiatica, Vitamin C"
            className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
          />
        </div>
      </div>

      {/* Usage Instructions */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-1.5">
          How to Apply / Usage Instructions
        </label>
        <textarea
          rows={3}
          value={attributes.usageInstructions}
          onChange={(e) => onChange({ ...attributes, usageInstructions: e.target.value })}
          placeholder="e.g. Apply 2-3 drops to cleansed skin before moisturizer. Use sunscreen during daytime."
          className="w-full px-3.5 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
        />
      </div>
    </div>
  );
}

interface OtherFieldsProps {
  attributes: OtherAttributes;
  onChange: (updated: OtherAttributes) => void;
}

export function OtherFields({ attributes, onChange }: OtherFieldsProps) {
  const customFields = attributes.customFields || [];

  const addRow = () => {
    onChange({
      customFields: [...customFields, { key: "", value: "" }],
    });
  };

  const updateRow = (index: number, keyOrVal: "key" | "value", text: string) => {
    const next = [...customFields];
    next[index] = { ...next[index], [keyOrVal]: text };
    onChange({ customFields: next });
  };

  const removeRow = (index: number) => {
    onChange({
      customFields: customFields.filter((_, idx) => idx !== index),
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)]">
          Custom Product Attributes
        </label>
        <button
          type="button"
          onClick={addRow}
          className="inline-flex items-center px-2.5 py-1 text-xs font-semibold rounded-md bg-blue-50 text-blue-700 hover:bg-blue-100 transition"
        >
          <svg className="w-3.5 h-3.5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Custom Field
        </button>
      </div>

      {customFields.length === 0 ? (
        <p className="text-xs text-[var(--ip-text-secondary)] italic bg-[var(--ip-bg-secondary)] p-3 rounded-lg border border-[var(--ip-divider)]">
          No custom attributes added yet. Click &quot;Add Custom Field&quot; to specify unique specifications for this item.
        </p>
      ) : (
        <div className="space-y-2">
          {customFields.map((field, idx) => (
            <div key={idx} className="flex items-center space-x-2">
              <input
                type="text"
                value={field.key}
                onChange={(e) => updateRow(idx, "key", e.target.value)}
                placeholder="Attribute (e.g. Dimensions)"
                className="w-1/3 px-3 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)]"
              />
              <input
                type="text"
                value={field.value}
                onChange={(e) => updateRow(idx, "value", e.target.value)}
                placeholder="Value (e.g. 15cm x 10cm x 5cm)"
                className="flex-1 px-3 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)]"
              />
              <button
                type="button"
                onClick={() => removeRow(idx)}
                className="p-2 text-[var(--ip-text-muted)] hover:text-rose-600 rounded-lg hover:bg-rose-50 transition"
                aria-label="Remove field"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

