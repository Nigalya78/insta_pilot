/**
 * RFC 4180-compliant CSV Parser and Normalizer for InstaPilot Product Import
 */

export interface ParsedCsvRaw {
  headers: string[];
  normalizedHeaders: (string | null)[];
  missingRequiredHeaders: string[];
  rows: Array<{
    rowNumber: number;
    raw: Record<string, string>;
  }>;
}

/**
 * Standard required headers for product import
 */
export const REQUIRED_CSV_COLUMNS = [
  "productName",
  "category",
  "sku",
  "price",
] as const;

/**
 * Header synonym normalizer
 */
export function normalizeHeader(rawHeader: string): string | null {
  const h = rawHeader.toLowerCase().trim().replace(/[-_\s]+/g, "");
  switch (h) {
    case "productname":
    case "name":
    case "title":
    case "item":
    case "itemname":
      return "productName";
    case "description":
    case "desc":
    case "details":
      return "description";
    case "category":
    case "cat":
      return "category";
    case "brand":
    case "vendor":
      return "brand";
    case "producttype":
    case "type":
      return "productType";
    case "sku":
    case "variantsku":
      return "sku";
    case "variantname":
    case "variant":
    case "option":
      return "variantName";
    case "price":
    case "unitprice":
    case "mrp":
      return "price";
    case "compareatprice":
    case "compareprice":
    case "originalprice":
    case "strikeoutprice":
      return "compareAtPrice";
    case "costprice":
    case "cost":
      return "costPrice";
    case "variantoptions":
    case "options":
    case "attributes":
      return "variantOptions";
    default:
      return null;
  }
}

/**
 * RFC 4180 compliant CSV parser
 * Supports quoted cells with commas, quotes, and newlines.
 */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, ""); // Strip UTF-8 BOM if present
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let insideQuotes = false;
  let i = 0;

  while (i < clean.length) {
    const char = clean[i];

    if (insideQuotes) {
      if (char === '"') {
        if (i + 1 < clean.length && clean[i + 1] === '"') {
          // Escaped double quote ("")
          currentField += '"';
          i += 2;
          continue;
        } else {
          // End of quoted field
          insideQuotes = false;
          i++;
          continue;
        }
      } else {
        currentField += char;
        i++;
        continue;
      }
    } else {
      if (char === '"') {
        insideQuotes = true;
        i++;
        continue;
      } else if (char === ",") {
        currentRow.push(currentField);
        currentField = "";
        i++;
        continue;
      } else if (char === "\r") {
        if (i + 1 < clean.length && clean[i + 1] === "\n") {
          i++;
        }
        currentRow.push(currentField);
        currentField = "";
        rows.push(currentRow);
        currentRow = [];
        i++;
        continue;
      } else if (char === "\n") {
        currentRow.push(currentField);
        currentField = "";
        rows.push(currentRow);
        currentRow = [];
        i++;
        continue;
      } else {
        currentField += char;
        i++;
        continue;
      }
    }
  }

  // Push remainder if any
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  // Filter out any blank rows
  return rows.filter((row) => row.some((field) => field.trim().length > 0));
}

/**
 * Parses raw CSV string into structured row records with normalized field names
 */
export function parseProductCsv(csvContent: string): ParsedCsvRaw {
  const table = parseCsv(csvContent);

  if (table.length === 0) {
    return {
      headers: [],
      normalizedHeaders: [],
      missingRequiredHeaders: [...REQUIRED_CSV_COLUMNS],
      rows: [],
    };
  }

  const rawHeaders = table[0].map((h) => h.trim());
  const normalizedHeaders = rawHeaders.map(normalizeHeader);

  // Check required columns
  const presentNormalized = new Set(
    normalizedHeaders.filter((h): h is string => h !== null)
  );

  const missingRequiredHeaders = REQUIRED_CSV_COLUMNS.filter(
    (req) => !presentNormalized.has(req)
  );

  const rows: ParsedCsvRaw["rows"] = [];

  for (let r = 1; r < table.length; r++) {
    const rawRow = table[r];
    const record: Record<string, string> = {};

    for (let c = 0; c < normalizedHeaders.length; c++) {
      const key = normalizedHeaders[c];
      if (key) {
        const val = rawRow[c] !== undefined ? rawRow[c].trim() : "";
        record[key] = val;
      }
    }

    rows.push({
      rowNumber: r + 1, // 1-indexed (headers are row 1)
      raw: record,
    });
  }

  return {
    headers: rawHeaders,
    normalizedHeaders,
    missingRequiredHeaders,
    rows,
  };
}

/**
 * Parses options string e.g. "Size: S, Colour: Blue" or '{"Size":"S","Colour":"Blue"}'
 */
export function parseVariantOptions(
  raw: string | undefined | null
): Record<string, string> {
  if (!raw || !raw.trim()) return {};
  const trimmed = raw.trim();

  // Try JSON
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(parsed)) {
          out[k.trim()] = String(v).trim();
        }
        return out;
      }
    } catch {
      // Fallback to key:value
    }
  }

  // Key:Value parsing
  const result: Record<string, string> = {};
  const pairs = trimmed.split(/[,;]/);
  for (const pair of pairs) {
    const parts = pair.split(":");
    if (parts.length >= 2) {
      const k = parts[0].trim();
      const v = parts.slice(1).join(":").trim();
      if (k && v) {
        result[k] = v;
      }
    }
  }
  return result;
}

/**
 * Generates sample CSV template for download
 */
export function generateCsvTemplate(): string {
  const headers = [
    "Product name",
    "Description",
    "Category",
    "Brand",
    "Product type",
    "SKU",
    "Variant name",
    "Price",
    "Compare-at price",
    "Cost price",
    "Variant options",
  ];

  const sampleRows = [
    [
      "Cotton Classic Kurti",
      "Premium 100% breathable cotton daily wear kurti",
      "CLOTHING",
      "InstaStyle",
      "VARIANT",
      "KURTI-BLU-S",
      "Blue / S",
      "799.00",
      "999.00",
      "450.00",
      "Size: S, Colour: Blue",
    ],
    [
      "Cotton Classic Kurti",
      "Premium 100% breathable cotton daily wear kurti",
      "CLOTHING",
      "InstaStyle",
      "VARIANT",
      "KURTI-BLU-M",
      "Blue / M",
      "799.00",
      "999.00",
      "450.00",
      "Size: M, Colour: Blue",
    ],
    [
      "Gold Plated Floral Necklace",
      "Handcrafted 18k gold plated floral necklace for celebrations",
      "JEWELLERY",
      "Aura Jewels",
      "STANDARD",
      "NCK-GLD-001",
      "Default",
      "499.00",
      "699.00",
      "220.00",
      "Material: Brass, Plating: Gold",
    ],
    [
      "Organic Millet Laddu",
      "Nutritious jaggery and pure ghee millet sweets (500g)",
      "FOOD",
      "NutriBites",
      "STANDARD",
      "LADDU-500G",
      "500g",
      "280.00",
      "320.00",
      "160.00",
      "Weight: 500g, Shelf Life: 30 days",
    ],
    [
      "Hydrating Rose Water Mist",
      "100% steam-distilled pure rose petal toner (100ml)",
      "BEAUTY",
      "GlowAura",
      "STANDARD",
      "ROSE-MIST-100",
      "Default",
      "350.00",
      "450.00",
      "150.00",
      "Volume: 100ml, Skin Type: All",
    ],
  ];

  const escapeCell = (val: string) => {
    if (val.includes(",") || val.includes('"') || val.includes("\n")) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  const lines = [
    headers.map(escapeCell).join(","),
    ...sampleRows.map((row) => row.map(escapeCell).join(",")),
  ];

  return lines.join("\r\n");
}

