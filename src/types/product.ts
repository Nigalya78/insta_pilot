import type { Product, ProductVariant, ProductImage, ProductStatus, ProductType } from "@prisma/client";

export type { Product, ProductVariant, ProductImage, ProductStatus, ProductType };

/**
 * Category-specific attribute schemas for JSON attributes field.
 */
export interface ClothingAttributes {
  fabric?: string;
  pattern?: string;
  careInstructions?: string;
  fit?: string;
  gender?: "men" | "women" | "unisex" | "kids";
  season?: string;
}

export interface JewelleryAttributes {
  metalType?: string;
  metalPurity?: string; // e.g. "22k Gold", "925 Silver"
  gemstone?: string;
  plating?: string;
  occasion?: string;
  closureType?: string;
}

export interface FoodAttributes {
  ingredients?: string[];
  shelfLife?: string; // e.g. "30 days"
  isVegetarian?: boolean;
  allergenInfo?: string[];
  storageInstructions?: string;
  fssaiNumber?: string;
}

export interface BeautyAttributes {
  skinType?: "oily" | "dry" | "combination" | "sensitive" | "all";
  hairType?: string;
  volumeOrWeight?: string;
  keyIngredients?: string[];
  benefits?: string[];
  expiryPeriod?: string;
}

export type ProductAttributes =
  | ClothingAttributes
  | JewelleryAttributes
  | FoodAttributes
  | BeautyAttributes
  | Record<string, unknown>;

/**
 * Variant options key-value store (e.g. { "size": "M", "color": "Blue" } or { "weight": "500g" })
 */
export type VariantOptions = Record<string, string | number>;

/**
 * Full Product representation including variants and images.
 */
export type ProductWithDetails = Product & {
  variants: ProductVariant[];
  images: ProductImage[];
};

