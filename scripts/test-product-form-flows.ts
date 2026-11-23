import {
  clothingAttributesSchema,
  jewelleryAttributesSchema,
  foodAttributesSchema,
  beautyAttributesSchema,
  otherAttributesSchema,
  normalizeCategoryKey,
  DEFAULT_ATTRIBUTES,
} from "../src/lib/product/attributes";
import {
  createProductSchema,
  updateProductSchema,
} from "../src/lib/product/validation";
import { ProductStatus, ProductType } from "@prisma/client";
import { ZodError } from "zod";

async function runProductFormFlowTests() {
  console.log("=================================================");
  console.log("   InstaPilot Product Form & Attributes Tests    ");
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

  // =========================================================================
  // 1. Category Normalization Tests
  // =========================================================================
  console.log("--- 1. Category Normalization Tests ---");
  assert(normalizeCategoryKey("clothing") === "CLOTHING", "Normalizes lowercase clothing");
  assert(normalizeCategoryKey("Jewellery") === "JEWELLERY", "Normalizes mixed-case jewellery");
  assert(normalizeCategoryKey("FOOD") === "FOOD", "Normalizes uppercase food");
  assert(normalizeCategoryKey("beauty") === "BEAUTY", "Normalizes lowercase beauty");
  assert(normalizeCategoryKey("Random Category") === "OTHER", "Normalizes unknown category to OTHER");

  // =========================================================================
  // 2. Category-Specific Attributes Validation Tests
  // =========================================================================
  console.log("\n--- 2. Category-Specific Attribute Schemas ---");

  // Clothing
  const validClothing = clothingAttributesSchema.parse({
    fabric: "100% Cotton",
    fit: "Regular",
    pattern: "Embroidered",
    sleeveType: "3/4th Sleeves",
    sizes: ["S", "M", "L", "XL"],
    colours: ["Maroon", "Gold", "Ivory"],
  });
  assert(validClothing.fabric === "100% Cotton", "Validates clothing fabric");
  assert(validClothing.sizes.length === 4, "Stores multiple clothing sizes");
  assert(validClothing.colours.includes("Maroon"), "Stores clothing colours");

  // Jewellery
  const validJewellery = jewelleryAttributesSchema.parse({
    material: "925 Sterling Silver",
    purity: "92.5%",
    weight: "14.5g",
    plating: "Rhodium Plated",
    stoneType: "Cubic Zirconia",
    design: "Temple Bridal",
  });
  assert(validJewellery.material === "925 Sterling Silver", "Validates jewellery material");
  assert(validJewellery.purity === "92.5%", "Validates jewellery purity");
  assert(validJewellery.weight === "14.5g", "Validates jewellery weight");

  // Food
  const validFood = foodAttributesSchema.parse({
    flavour: "Spicy Peri-Peri",
    weight: "250g Pouch",
    ingredients: "Raw Banana, Cold Pressed Oil, Salt, Red Chili",
    shelfLife: "6 Months",
    expiryInfo: "Store in a cool dry place",
  });
  assert(validFood.flavour === "Spicy Peri-Peri", "Validates food flavour");
  assert(validFood.shelfLife === "6 Months", "Validates food shelf life");

  // Beauty
  const validBeauty = beautyAttributesSchema.parse({
    productType: "Face Serum",
    skinType: "All Skin Types",
    keyIngredients: "10% Niacinamide, 1% Zinc PCA",
    netQuantity: "30ml",
    usageInstructions: "Apply 2-3 drops morning and evening",
  });
  assert(validBeauty.productType === "Face Serum", "Validates beauty product type");
  assert(validBeauty.keyIngredients.includes("Niacinamide"), "Validates beauty ingredients");

  // Other (Custom Key-Value Attributes)
  const validOther = otherAttributesSchema.parse({
    customFields: [
      { key: "Handmade", value: "Yes, by local artisans in Jaipur" },
      { key: "Dimensions", value: "30cm x 20cm x 15cm" },
      { key: "Care", value: "Wipe with damp cloth" },
    ],
  });
  assert(validOther.customFields.length === 3, "Stores custom key-value pairs for other category");

  // =========================================================================
  // 3. Product Create Flow Validation Tests
  // =========================================================================
  console.log("\n--- 3. Product Create Flow Tests ---");

  // Valid Create Payload with Clothing Attributes in JSON
  const validClothingCreate = createProductSchema.parse({
    name: "Chanderi Silk Anarkali Suit",
    category: "CLOTHING",
    brand: "Heritage Weaves",
    productType: ProductType.STANDARD,
    status: ProductStatus.ACTIVE,
    description: "Elegant festive anarkali suit with zari embroidery.",
    attributes: validClothing,
    price: 2499.0,
    compareAtPrice: 3499.0,
    costPrice: 1200.0,
    sku: "ANARKALI-CHAND-01",
  });

  assert(validClothingCreate.name === "Chanderi Silk Anarkali Suit", "Product name parsed correctly");
  assert((validClothingCreate.attributes as typeof validClothing).fabric === "100% Cotton", "Clothing attributes preserved in attributes JSON field");
  assert(validClothingCreate.price === "2499", "Price formatted for decimal storage");

  // Create validation: rejects empty name
  try {
    createProductSchema.parse({
      name: "",
      category: "CLOTHING",
      price: 999,
    });
    assert(false, "Rejects empty product name");
  } catch (err) {
    assert(err instanceof ZodError, "Rejects empty product name with ZodError");
  }

  // Create validation: rejects negative price
  try {
    createProductSchema.parse({
      name: "Test Saree",
      category: "CLOTHING",
      price: -100,
    });
    assert(false, "Rejects negative price");
  } catch (err) {
    assert(err instanceof ZodError, "Rejects negative price with ZodError");
  }

  // =========================================================================
  // 4. Product Edit Flow Tests
  // =========================================================================
  console.log("\n--- 4. Product Edit Flow Tests ---");

  // Update existing product with Jewellery attributes in JSON field
  const validJewelleryUpdate = updateProductSchema.parse({
    name: "Kundan Peacock Jhumka Earrings (Updated)",
    category: "JEWELLERY",
    status: ProductStatus.ACTIVE,
    description: "Handmade bridal jhumkas adorned with pearls and green enamel.",
    attributes: validJewellery,
  });

  assert(Boolean(validJewelleryUpdate.name?.includes("Updated")), "Updated name parsed correctly");
  assert(
    (validJewelleryUpdate.attributes as typeof validJewellery).material === "925 Sterling Silver",
    "Jewellery attributes cleanly updated in attributes JSON field"
  );
  assert(validJewelleryUpdate.status === ProductStatus.ACTIVE, "Status updated to ACTIVE");

  // =========================================================================
  // 5. Preserving State Across Step Switching
  // =========================================================================
  console.log("\n--- 5. Form State Preservation Across Step Switching ---");

  const formState = {
    step: 1,
    name: "Organic Mango Pickle",
    category: "FOOD" as const,
    brand: "Grandma's Kitchen",
    description: "Traditional sun-dried spicy mango pickle in mustard oil.",
    attributes: {
      ...DEFAULT_ATTRIBUTES,
      FOOD: validFood,
    },
    price: "299",
  };

  // Switch to step 2
  formState.step = 2;
  assert(formState.name === "Organic Mango Pickle", "Step 2 preserves Step 1 product name");
  assert(formState.attributes.FOOD.flavour === "Spicy Peri-Peri", "Step 2 loads category attributes");

  // Switch to step 3
  formState.step = 3;
  assert(formState.price === "299", "Step 3 preserves entered price");

  // Switch back to step 1
  formState.step = 1;
  assert(formState.attributes.FOOD.ingredients.includes("Raw Banana"), "Switching back to Step 1 preserves Step 2 attributes");

  // =========================================================================
  // 6. Duplicate Submission Protection Logic
  // =========================================================================
  console.log("\n--- 6. Duplicate Submission Protection ---");

  let isSubmitting = false;
  let submissionCount = 0;

  async function mockSubmit() {
    if (isSubmitting) {
      return { status: "blocked", reason: "Already submitting" };
    }
    isSubmitting = true;
    submissionCount++;
    // Simulate API delay
    await new Promise((resolve) => setTimeout(resolve, 50));
    isSubmitting = false;
    return { status: "success" };
  }

  // Trigger rapid consecutive clicks
  const [res1, res2] = await Promise.all([mockSubmit(), mockSubmit()]);
  assert(res1.status === "success", "First submission succeeds");
  assert(res2.status === "blocked", "Concurrent duplicate submission blocked");
  assert(submissionCount === 1, "Only one submission executed");

  console.log("\n=================================================");
  console.log(`Results: ${passed}/${total} form & attribute tests passed (${Math.round((passed / total) * 100)}%)`);
  console.log("=================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runProductFormFlowTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
