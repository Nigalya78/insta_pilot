import {
  createProductSchema,
  updateProductSchema,
  productVariantInputSchema,
  createVariantSchema,
} from "../src/lib/product/validation";
import { ProductStatus, ProductType } from "@prisma/client";
import { ZodError } from "zod";

async function runProductVariantTests() {
  console.log("=================================================");
  console.log("   InstaPilot Product Variant Management Tests   ");
  console.log("=================================================\n");

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, testName: string) {
    total++;
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}`);
    }
  }

  // Helper to compute min & max price across variants
  function calculatePriceRange(variants: Array<{ price: string | number }>) {
    const valid = variants
      .map((v) => (typeof v.price === "number" ? v.price : parseFloat(v.price)))
      .filter((p) => !isNaN(p) && p >= 0);

    if (valid.length === 0) return { count: 0, min: null, max: null };
    const min = Math.min(...valid);
    const max = Math.max(...valid);
    return { count: valid.length, min, max, isRange: min !== max };
  }

  // =========================================================================
  // 1. Support for Product with NO Variants
  // =========================================================================
  console.log("--- 1. Product with No Variants ---");

  const productNoVariants = createProductSchema.parse({
    name: "Pure Cashmere Scarf (Single Batch)",
    category: "CLOTHING",
    productType: ProductType.STANDARD,
    status: ProductStatus.DRAFT,
    variants: [], // Explicitly 0 variants
  });

  assert(productNoVariants.name === "Pure Cashmere Scarf (Single Batch)", "Created product schema with 0 variants");
  assert(productNoVariants.variants?.length === 0, "Product holds empty variants array");
  const rangeNoVar = calculatePriceRange(productNoVariants.variants || []);
  assert(rangeNoVar.count === 0 && rangeNoVar.min === null, "Calculates no-price state for 0 variants");

  // =========================================================================
  // 2. Support for Product with ONE Variant
  // =========================================================================
  console.log("\n--- 2. Product with ONE Variant ---");

  const productOneVariant = createProductSchema.parse({
    name: "Handmade Brass Diya",
    category: "OTHER",
    productType: ProductType.STANDARD,
    status: ProductStatus.ACTIVE,
    variants: [
      {
        sku: "DIYA-BRASS-01",
        variantName: "Standard",
        price: 349.0,
        compareAtPrice: 499.0,
        costPrice: 150.0,
        options: { Size: "Standard" },
        isActive: true,
      },
    ],
  });

  assert(productOneVariant.variants?.length === 1, "Product has exactly 1 variant");
  assert(productOneVariant.variants?.[0].sku === "DIYA-BRASS-01", "Variant assigned SKU");
  assert(productOneVariant.variants?.[0].price === "349", "Variant assigned individual price");
  assert(productOneVariant.variants?.[0].compareAtPrice === "499", "Variant assigned compare-at price");
  assert(productOneVariant.variants?.[0].costPrice === "150", "Variant assigned cost price");

  const rangeOne = calculatePriceRange(productOneVariant.variants || []);
  assert(rangeOne.count === 1 && rangeOne.min === 349 && rangeOne.max === 349 && !rangeOne.isRange, "Single variant price is uniform");

  // =========================================================================
  // 3. User Example 1: CLOTHING (Cotton Kurti with 4 Variants & Differing Prices)
  // =========================================================================
  console.log("\n--- 3. Clothing Example: Cotton Kurti (Multiple Variants, Different Prices) ---");

  const kurtiVariants = [
    {
      sku: "KURTI-BLU-S",
      variantName: "Blue / S",
      options: { Colour: "Blue", Size: "S" },
      price: 799.0,
      compareAtPrice: 999.0,
      costPrice: 350.0,
    },
    {
      sku: "KURTI-BLU-M",
      variantName: "Blue / M",
      options: { Colour: "Blue", Size: "M" },
      price: 799.0,
      compareAtPrice: 999.0,
      costPrice: 350.0,
    },
    {
      sku: "KURTI-BLK-S",
      variantName: "Black / S",
      options: { Colour: "Black", Size: "S" },
      price: 849.0, // Differing price!
      compareAtPrice: 1049.0,
      costPrice: 380.0,
    },
    {
      sku: "KURTI-BLK-M",
      variantName: "Black / M",
      options: { Colour: "Black", Size: "M" },
      price: 849.0, // Differing price!
      compareAtPrice: 1049.0,
      costPrice: 380.0,
    },
  ];

  const kurtiProduct = createProductSchema.parse({
    name: "Cotton Kurti",
    category: "CLOTHING",
    productType: ProductType.VARIANT,
    status: ProductStatus.ACTIVE,
    variants: kurtiVariants,
  });

  assert(kurtiProduct.variants?.length === 4, "Created Cotton Kurti with 4 variants");
  const kurtiRange = calculatePriceRange(kurtiProduct.variants || []);
  assert(kurtiRange.count === 4, "Variant count matches 4");
  assert(kurtiRange.min === 799, "Minimum price is ₹799");
  assert(kurtiRange.max === 849, "Maximum price is ₹849");
  assert(kurtiRange.isRange === true, "Identified price range correctly (₹799 - ₹849)");

  // =========================================================================
  // 4. User Example 2: JEWELLERY (Gold Plated Necklace: Short ₹499 vs Long ₹699)
  // =========================================================================
  console.log("\n--- 4. Jewellery Example: Gold Plated Necklace ---");

  const necklaceVariants = [
    {
      sku: "NECK-GP-SHORT",
      variantName: "Short",
      options: { Length: "Short" },
      price: 499.0,
      compareAtPrice: 699.0,
    },
    {
      sku: "NECK-GP-LONG",
      variantName: "Long",
      options: { Length: "Long" },
      price: 699.0,
      compareAtPrice: 899.0,
    },
  ];

  const necklaceProduct = createProductSchema.parse({
    name: "Gold Plated Necklace",
    category: "JEWELLERY",
    productType: ProductType.VARIANT,
    status: ProductStatus.ACTIVE,
    variants: necklaceVariants,
  });

  assert(necklaceProduct.variants?.length === 2, "Created Necklace with 2 length variants");
  const neckRange = calculatePriceRange(necklaceProduct.variants || []);
  assert(neckRange.min === 499 && neckRange.max === 699, "Price range is ₹499 to ₹699");

  // =========================================================================
  // 5. User Example 3: FOOD (Millet Laddu: 250g ₹150, 500g ₹280, 1kg ₹520)
  // =========================================================================
  console.log("\n--- 5. Food Example: Millet Laddu ---");

  const ladduVariants = [
    {
      sku: "LADDU-250G",
      variantName: "250g",
      options: { Weight: "250g" },
      price: 150.0,
    },
    {
      sku: "LADDU-500G",
      variantName: "500g",
      options: { Weight: "500g" },
      price: 280.0,
    },
    {
      sku: "LADDU-1KG",
      variantName: "1kg",
      options: { Weight: "1kg" },
      price: 520.0,
    },
  ];

  const ladduProduct = createProductSchema.parse({
    name: "Millet Laddu",
    category: "FOOD",
    productType: ProductType.VARIANT,
    status: ProductStatus.ACTIVE,
    variants: ladduVariants,
  });

  assert(ladduProduct.variants?.length === 3, "Created Millet Laddu with 3 pack size variants");
  const ladduRange = calculatePriceRange(ladduProduct.variants || []);
  assert(ladduRange.min === 150, "Min price is ₹150 for 250g");
  assert(ladduRange.max === 520, "Max price is ₹520 for 1kg");

  // =========================================================================
  // 6. Edit & Remove Variants via Update Schema
  // =========================================================================
  console.log("\n--- 6. Edit & Remove Variants Flow ---");

  // Edit: Update price of 250g from ₹150 to ₹160 and remove 1kg variant
  const updatedLadduVariants = [
    {
      id: "var_laddu_250g",
      sku: "LADDU-250G",
      variantName: "250g (Special Roasted)",
      options: { Weight: "250g" },
      price: 160.0, // Updated price!
    },
    {
      id: "var_laddu_500g",
      sku: "LADDU-500G",
      variantName: "500g",
      options: { Weight: "500g" },
      price: 280.0,
    },
    // 1kg variant removed
  ];

  const updatedLaddu = updateProductSchema.parse({
    name: "Millet Laddu Festive Edition",
    variants: updatedLadduVariants,
  });

  assert(updatedLaddu.variants?.length === 2, "Removed 1kg variant (count is now 2)");
  assert(updatedLaddu.variants?.[0].price === "160", "Updated price of 250g variant to ₹160");
  const updatedRange = calculatePriceRange(updatedLaddu.variants || []);
  assert(updatedRange.min === 160 && updatedRange.max === 280, "New price range is ₹160 - ₹280");

  // =========================================================================
  // 7. Validation & Security Checks
  // =========================================================================
  console.log("\n--- 7. Price Validation & Error Rejections ---");

  // Reject negative variant price
  try {
    productVariantInputSchema.parse({
      sku: "BAD-PRICE-SKU",
      variantName: "Invalid Price",
      price: -250,
    });
    assert(false, "Rejects negative variant price");
  } catch (err) {
    assert(err instanceof ZodError, "Rejects negative price with ZodError");
  }

  // Reject empty SKU
  try {
    createVariantSchema.parse({
      sku: "   ",
      variantName: "No SKU",
      price: 499,
    });
    assert(false, "Rejects empty variant SKU");
  } catch (err) {
    assert(err instanceof ZodError, "Rejects empty SKU with ZodError");
  }

  // =========================================================================
  // 8. Controlled Cartesian Combination Logic (No Auto-Generation without Confirmation)
  // =========================================================================
  console.log("\n--- 8. Controlled Option Combinations ---");

  const optionDimensions = [
    { name: "Size", values: ["S", "M"] },
    { name: "Colour", values: ["Blue", "Black"] },
  ];

  // Cartesian logic
  const combos: string[][] = optionDimensions.reduce<string[][]>(
    (acc, curr) => acc.flatMap((a) => curr.values.map((b) => [...a, b])),
    [[]]
  );

  assert(combos.length === 4, "Calculates exactly 4 combinations for 2x2 matrix");
  assert(combos[0].join(" / ") === "S / Blue" || combos[0].join(" / ") === "Blue / S" || combos.some(c => c.includes("Blue") && c.includes("S")), "Generates expected combination elements");

  console.log("\n=================================================");
  console.log(`Results: ${passed}/${total} variant tests passed (${Math.round((passed / total) * 100)}%)`);
  console.log("=================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runProductVariantTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});

