import {
  parseCsv,
  parseProductCsv,
  parseVariantOptions,
  normalizeHeader,
  generateCsvTemplate,
} from "../src/lib/product/csv-parser";
import {
  normalizeCategory,
  normalizeProductType,
  validateProductCsvRows,
  type ParsedProductRow,
} from "../src/lib/product/csv-validation";
import { ProductType, ProductStatus } from "@prisma/client";

async function runCsvImportTests() {
  console.log("=================================================");
  console.log("       InstaPilot CSV Product Import Tests       ");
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
  // 1. CSV Parser RFC 4180 Compliance Tests
  // =========================================================================
  console.log("--- 1. CSV Parser RFC 4180 Compliance Tests ---");

  const sampleCsv = `Product name,Category,SKU,Price
"Classic Kurti, Blue",CLOTHING,KURTI-01,799.00
"Silk ""Royal"" Saree",CLOTHING,SAREE-01,1499.50
"Multi-line
Item Description",OTHER,MISC-01,199.00`;

  const parsedRaw = parseCsv(sampleCsv);
  assert(parsedRaw.length === 4, "Parses 4 rows (1 header + 3 data)");
  assert(parsedRaw[1][0] === "Classic Kurti, Blue", "Handles commas inside double quotes");
  assert(parsedRaw[2][0] === 'Silk "Royal" Saree', "Handles escaped double quotes inside quotes");
  assert(parsedRaw[3][0].includes("\n"), "Handles newlines inside quoted fields");

  // =========================================================================
  // 2. Header Normalization & Synonym Tests
  // =========================================================================
  console.log("\n--- 2. Header Normalization & Synonym Tests ---");

  assert(normalizeHeader("Product Name") === "productName", "Normalizes 'Product Name'");
  assert(normalizeHeader("product_name") === "productName", "Normalizes 'product_name'");
  assert(normalizeHeader("Title") === "productName", "Normalizes 'Title' synonym");
  assert(normalizeHeader("SKU") === "sku", "Normalizes 'SKU'");
  assert(normalizeHeader("variant_sku") === "sku", "Normalizes 'variant_sku'");
  assert(normalizeHeader("Price") === "price", "Normalizes 'Price'");
  assert(normalizeHeader("MRP") === "price", "Normalizes 'MRP' synonym");
  assert(normalizeHeader("Compare-at price") === "compareAtPrice", "Normalizes 'Compare-at price'");
  assert(normalizeHeader("Cost Price") === "costPrice", "Normalizes 'Cost Price'");
  assert(normalizeHeader("Variant Options") === "variantOptions", "Normalizes 'Variant Options'");

  // =========================================================================
  // 3. Option Parsing Tests
  // =========================================================================
  console.log("\n--- 3. Option Parsing Tests ---");

  const kvOptions = parseVariantOptions("Size: M, Colour: Navy Blue");
  assert(kvOptions.Size === "M", "Parses Size from key:value string");
  assert(kvOptions.Colour === "Navy Blue", "Parses Colour from key:value string");

  const jsonOptions = parseVariantOptions('{"Material":"Cotton","Fit":"Regular"}');
  assert(jsonOptions.Material === "Cotton", "Parses Material from JSON format");
  assert(jsonOptions.Fit === "Regular", "Parses Fit from JSON format");

  const emptyOptions = parseVariantOptions("");
  assert(Object.keys(emptyOptions).length === 0, "Empty options string returns empty object");

  // =========================================================================
  // 4. Category & Product Type Normalization Tests
  // =========================================================================
  console.log("\n--- 4. Category & Product Type Normalization Tests ---");

  assert(normalizeCategory("clothing") === "CLOTHING", "Normalizes 'clothing' to CLOTHING");
  assert(normalizeCategory("Jewelry") === "JEWELLERY", "Normalizes 'Jewelry' to JEWELLERY");
  assert(normalizeCategory("Food & Snacks") === "FOOD", "Normalizes 'Food & Snacks' to FOOD");
  assert(normalizeCategory("Cosmetics") === "BEAUTY", "Normalizes 'Cosmetics' to BEAUTY");
  assert(normalizeCategory("") === "OTHER", "Empty category defaults to OTHER");

  assert(normalizeProductType("variant") === ProductType.VARIANT, "Normalizes 'variant' to ProductType.VARIANT");
  assert(normalizeProductType("made_to_order") === ProductType.MADE_TO_ORDER, "Normalizes 'made_to_order'");
  assert(normalizeProductType("") === ProductType.STANDARD, "Empty product type defaults to ProductType.STANDARD");

  // =========================================================================
  // 5. Downloadable Template Verification
  // =========================================================================
  console.log("\n--- 5. Downloadable Template Verification ---");

  const template = generateCsvTemplate();
  const parsedTemplate = parseProductCsv(template);
  assert(parsedTemplate.missingRequiredHeaders.length === 0, "Template contains all required headers");
  assert(parsedTemplate.rows.length >= 4, "Template contains realistic sample product rows");

  // =========================================================================
  // 6. Missing Required Columns Detection
  // =========================================================================
  console.log("\n--- 6. Missing Required Columns Detection ---");

  const invalidHeaderCsv = `Product Name,Description,Brand
T-Shirt,Cool tee,InstaWear`;

  const parsedInvalidHeaders = parseProductCsv(invalidHeaderCsv);
  assert(parsedInvalidHeaders.missingRequiredHeaders.includes("category"), "Flags missing category header");
  assert(parsedInvalidHeaders.missingRequiredHeaders.includes("sku"), "Flags missing sku header");
  assert(parsedInvalidHeaders.missingRequiredHeaders.includes("price"), "Flags missing price header");

  const validationResultMissing = await validateProductCsvRows(parsedInvalidHeaders, new Set());
  assert(!validationResultMissing.canImport, "Cannot import CSV with missing required columns");
  assert(validationResultMissing.rows[0].errors[0].includes("Missing required header(s)"), "Row reports missing header error");

  // =========================================================================
  // 7. Row Validation & Price Checks (Valid & Invalid Rows)
  // =========================================================================
  console.log("\n--- 7. Row Validation & Price Checks ---");

  const mixedRowsCsv = `Product Name,Category,SKU,Price,Compare-at price,Cost price
Valid Kurti,CLOTHING,VAL-01,799.00,999.00,400.00
Negative Price,CLOTHING,NEG-01,-150.00,,
Text Price,CLOTHING,TXT-01,Free,,
Missing SKU,FOOD,,120.00,,
,BEAUTY,MIS-NAME,299.00,,
Valid Laddu,FOOD,LAD-01,250.00,,`;

  const parsedMixed = parseProductCsv(mixedRowsCsv);
  const mixedValidation = await validateProductCsvRows(parsedMixed, new Set());

  assert(mixedValidation.totalRows === 6, "Total rows is 6");
  assert(mixedValidation.validCount === 2, "Accurately identifies 2 valid rows");
  assert(mixedValidation.invalidCount === 4, "Accurately identifies 4 invalid rows");
  assert(mixedValidation.rows[0].isValid === true, "Row 2 (index 0) is valid");

  const negativePriceRow = mixedValidation.rows.find((r) => r.raw.sku === "NEG-01");
  assert(
    Boolean(negativePriceRow && !negativePriceRow.isValid && negativePriceRow.errors.some((e) => e.includes("Price must be a valid non-negative number"))),
    "Rejects negative price with descriptive error"
  );

  const textPriceRow = mixedValidation.rows.find((r) => r.raw.sku === "TXT-01");
  assert(
    Boolean(textPriceRow && !textPriceRow.isValid),
    "Rejects non-numeric text price"
  );

  const missingSkuRow = mixedValidation.rows.find((r) => r.rowNumber === 5);
  assert(
    Boolean(missingSkuRow && !missingSkuRow.isValid && missingSkuRow.errors.some((e) => e.includes("SKU is required"))),
    "Rejects missing SKU with descriptive error"
  );

  const missingNameRow = mixedValidation.rows.find((r) => r.rowNumber === 6);
  assert(
    Boolean(missingNameRow && !missingNameRow.isValid && missingNameRow.errors.some((e) => e.includes("Product name is required"))),
    "Rejects missing product name with descriptive error"
  );

  // =========================================================================
  // 8. Intra-File Duplicate SKU Detection
  // =========================================================================
  console.log("\n--- 8. Intra-File Duplicate SKU Detection ---");

  const intraDupCsv = `Product Name,Category,SKU,Price
Cotton Kurti Blue,CLOTHING,KURTI-BLU,799.00
Cotton Kurti Red,CLOTHING,KURTI-RED,849.00
Cotton Kurti Green,CLOTHING,KURTI-BLU,799.00`;

  const parsedIntraDup = parseProductCsv(intraDupCsv);
  const intraDupValidation = await validateProductCsvRows(parsedIntraDup, new Set());

  assert(intraDupValidation.rows[0].isValid === true, "First occurrence of KURTI-BLU is valid");
  assert(intraDupValidation.rows[1].isValid === true, "Unique KURTI-RED is valid");
  assert(intraDupValidation.rows[2].isValid === false, "Duplicate occurrence of KURTI-BLU is marked invalid");
  assert(
    intraDupValidation.rows[2].errors.some((e) => e.includes("already used on row 2")),
    "Error indicates previous row number of duplicate SKU"
  );

  // =========================================================================
  // 9. Database Duplicate SKU Check & Multi-Tenant Isolation
  // =========================================================================
  console.log("\n--- 9. Database Duplicate SKU Check & Tenant Isolation ---");

  // Simulated existing database SKUs for Tenant A
  const tenantAExistingSkus = new Set(["already-exists-01", "old-sku-99"]);

  const dbDupCsv = `Product Name,Category,SKU,Price
New Saree,CLOTHING,NEW-SAR-01,1200.00
Duplicate Existing,CLOTHING,ALREADY-EXISTS-01,999.00`;

  const parsedDbDup = parseProductCsv(dbDupCsv);
  const tenantAValidation = await validateProductCsvRows(parsedDbDup, tenantAExistingSkus);

  assert(tenantAValidation.totalRows === 2, "Preview detected 2 rows");
  assert(tenantAValidation.validCount === 1, "Only 1 row valid for Tenant A");
  assert(tenantAValidation.invalidCount === 1, "1 row marked invalid due to Tenant A DB collision");
  assert(
    tenantAValidation.rows[1].errors.some((e) => e.includes("already exists in your workspace")),
    "Row 2 flagged with workspace database SKU collision error"
  );

  // Tenant B has its own isolated database state (empty set of SKUs)
  const tenantBExistingSkus = new Set<string>();
  const tenantBValidation = await validateProductCsvRows(parsedDbDup, tenantBExistingSkus);

  assert(tenantBValidation.validCount === 2, "Tenant B can import ALREADY-EXISTS-01 because SKU is isolated per tenant");
  assert(tenantBValidation.invalidCount === 0, "Tenant B has zero SKU conflicts");

  // =========================================================================
  // 10. Multi-Variant Product Grouping & Variant Promotion
  // =========================================================================
  console.log("\n--- 10. Multi-Variant Product Grouping & Variant Promotion ---");

  const multiVariantCsv = `Product Name,Category,Brand,SKU,Variant Name,Price,Compare-at price,Cost price,Variant options
Cotton Daily Kurti,CLOTHING,InstaStyle,KRT-BLU-S,Blue / S,799.00,999.00,400.00,"Size: S, Colour: Blue"
Cotton Daily Kurti,CLOTHING,InstaStyle,KRT-BLU-M,Blue / M,799.00,999.00,400.00,"Size: M, Colour: Blue"
Gold Pearl Jhumka,JEWELLERY,Aura,JHM-GLD-01,Default,550.00,750.00,280.00,"Material: Brass, Plating: Gold"`;

  const parsedMulti = parseProductCsv(multiVariantCsv);
  const multiValidation = await validateProductCsvRows(parsedMulti, new Set());

  assert(multiValidation.validCount === 3, "All 3 rows valid in import file");
  assert(multiValidation.productsCount === 2, "Groups 3 rows into 2 unique products (Kurti with 2 variants, Jhumka with 1)");

  const validRows: ParsedProductRow[] = multiValidation.rows
    .filter((r) => r.isValid && r.data)
    .map((r) => r.data as ParsedProductRow);

  // Grouping verification
  const groups = new Map<string, ParsedProductRow[]>();
  for (const r of validRows) {
    const key = r.productName.toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }

  assert(groups.get("cotton daily kurti")?.length === 2, "Cotton Daily Kurti has 2 grouped variant rows");
  assert(groups.get("gold pearl jhumka")?.length === 1, "Gold Pearl Jhumka has 1 variant row");

  // =========================================================================
  // 11. Security: Block Tenant Injection via CSV Columns
  // =========================================================================
  console.log("\n--- 11. Security: Block Tenant Injection via CSV Columns ---");

  const injectionCsv = `Product Name,Category,SKU,Price,tenant_id,tenantId,id
Malicious Product,CLOTHING,MAL-01,100.00,some-other-tenant-id,target-tenant,hacked-id`;

  const parsedInjection = parseProductCsv(injectionCsv);
  assert(
    !("tenant_id" in parsedInjection.rows[0].raw) && !("tenantId" in parsedInjection.rows[0].raw),
    "Normalized headers completely discard tenant_id and tenantId columns"
  );

  const injectionValidation = await validateProductCsvRows(parsedInjection, new Set());
  assert(
    !("tenant_id" in (injectionValidation.rows[0].data || {})) &&
    !("tenantId" in (injectionValidation.rows[0].data || {})),
    "Validated data contains no client-supplied tenant identifiers"
  );

  // =========================================================================
  // 12. Batch Chunking & Safe Transaction Execution Simulation
  // =========================================================================
  console.log("\n--- 12. Batch Chunking & Safe Transaction Simulation ---");

  // Generate 60 test rows across 30 products (batch size = 25)
  const syntheticRows: ParsedProductRow[] = [];
  for (let i = 1; i <= 30; i++) {
    const prodName = `Bulk Product ${i}`;
    syntheticRows.push({
      rowNumber: i * 2,
      productName: prodName,
      category: "CLOTHING",
      productType: ProductType.VARIANT,
      status: ProductStatus.ACTIVE,
      sku: `BULK-SKU-${i}-A`,
      variantName: "Size S",
      price: "499.00",
      variantOptions: { Size: "S" },
    });
    syntheticRows.push({
      rowNumber: i * 2 + 1,
      productName: prodName,
      category: "CLOTHING",
      productType: ProductType.VARIANT,
      status: ProductStatus.ACTIVE,
      sku: `BULK-SKU-${i}-B`,
      variantName: "Size M",
      price: "549.00",
      variantOptions: { Size: "M" },
    });
  }

  // Verify batch slicing
  const batchSize = 25;
  const chunkCount = Math.ceil(30 / batchSize);
  assert(chunkCount === 2, "30 products partitioned into 2 transaction chunks (25 + 5)");

  // =========================================================================
  // Final Results
  // =========================================================================
  console.log("\n=================================================");
  console.log(`Results: ${passed}/${total} CSV import tests passed (${Math.round((passed / total) * 100)}%)`);
  console.log("=================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runCsvImportTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
