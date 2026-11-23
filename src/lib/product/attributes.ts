import { z } from "zod";

export const clothingAttributesSchema = z.object({
  fabric: z.string().trim().max(100).optional().default(""),
  fit: z.string().trim().max(100).optional().default(""),
  pattern: z.string().trim().max(100).optional().default(""),
  sleeveType: z.string().trim().max(100).optional().default(""),
  sizes: z.array(z.string().trim()).optional().default([]),
  colours: z.array(z.string().trim()).optional().default([]),
});

export const jewelleryAttributesSchema = z.object({
  material: z.string().trim().max(100).optional().default(""),
  purity: z.string().trim().max(50).optional().default(""),
  weight: z.string().trim().max(50).optional().default(""),
  plating: z.string().trim().max(100).optional().default(""),
  stoneType: z.string().trim().max(100).optional().default(""),
  design: z.string().trim().max(100).optional().default(""),
});

export const foodAttributesSchema = z.object({
  flavour: z.string().trim().max(100).optional().default(""),
  weight: z.string().trim().max(50).optional().default(""),
  ingredients: z.string().trim().max(2000).optional().default(""),
  shelfLife: z.string().trim().max(100).optional().default(""),
  expiryInfo: z.string().trim().max(500).optional().default(""),
});

export const beautyAttributesSchema = z.object({
  productType: z.string().trim().max(100).optional().default(""),
  skinType: z.string().trim().max(100).optional().default(""),
  keyIngredients: z.string().trim().max(1000).optional().default(""),
  netQuantity: z.string().trim().max(50).optional().default(""),
  usageInstructions: z.string().trim().max(2000).optional().default(""),
});

export const customAttributeItemSchema = z.object({
  key: z.string().trim().min(1, "Attribute name is required").max(100),
  value: z.string().trim().min(1, "Attribute value is required").max(500),
});

export const otherAttributesSchema = z.object({
  customFields: z.array(customAttributeItemSchema).optional().default([]),
});

export type ClothingAttributes = z.infer<typeof clothingAttributesSchema>;
export type JewelleryAttributes = z.infer<typeof jewelleryAttributesSchema>;
export type FoodAttributes = z.infer<typeof foodAttributesSchema>;
export type BeautyAttributes = z.infer<typeof beautyAttributesSchema>;
export type OtherAttributes = z.infer<typeof otherAttributesSchema>;

export type CategoryAttributesMap = {
  CLOTHING: ClothingAttributes;
  JEWELLERY: JewelleryAttributes;
  FOOD: FoodAttributes;
  BEAUTY: BeautyAttributes;
  OTHER: OtherAttributes;
};

export const DEFAULT_ATTRIBUTES: CategoryAttributesMap = {
  CLOTHING: {
    fabric: "",
    fit: "",
    pattern: "",
    sleeveType: "",
    sizes: [],
    colours: [],
  },
  JEWELLERY: {
    material: "",
    purity: "",
    weight: "",
    plating: "",
    stoneType: "",
    design: "",
  },
  FOOD: {
    flavour: "",
    weight: "",
    ingredients: "",
    shelfLife: "",
    expiryInfo: "",
  },
  BEAUTY: {
    productType: "",
    skinType: "",
    keyIngredients: "",
    netQuantity: "",
    usageInstructions: "",
  },
  OTHER: {
    customFields: [],
  },
};

/**
 * Normalizes category string to uppercase canonical key
 */
export function normalizeCategoryKey(category: string): keyof CategoryAttributesMap {
  const upper = category.toUpperCase().trim();
  if (upper === "CLOTHING") return "CLOTHING";
  if (upper === "JEWELLERY") return "JEWELLERY";
  if (upper === "FOOD") return "FOOD";
  if (upper === "BEAUTY") return "BEAUTY";
  return "OTHER";
}

