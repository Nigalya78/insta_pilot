import { z } from "zod";

/**
 * Normalizes phone numbers by removing all whitespace, dashes, dots, and brackets.
 */
export function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const cleaned = phone.trim().replace(/[\s\-\(\)\.]/g, "");
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Returns alternative canonical representations of an Indian or international phone number
 * so queries can find existing records whether stored with +91, 91, 0, or just 10 digits.
 */
export function getPhoneVariants(phone: string | null | undefined): string[] {
  const norm = normalizePhone(phone);
  if (!norm) return [];

  const variants = new Set<string>();
  variants.add(norm);

  // If starts with +, add variant without +
  if (norm.startsWith("+")) {
    const withoutPlus = norm.substring(1);
    variants.add(withoutPlus);

    // If starts with +91 and has 12 chars (+91 + 10 digits)
    if (norm.startsWith("+91") && norm.length === 13) {
      const tenDigits = norm.substring(3);
      variants.add(tenDigits);
      variants.add(`0${tenDigits}`);
      variants.add(`91${tenDigits}`);
    }
  } else if (norm.startsWith("91") && norm.length === 12) {
    const tenDigits = norm.substring(2);
    variants.add(tenDigits);
    variants.add(`+91${tenDigits}`);
    variants.add(`0${tenDigits}`);
  } else if (norm.startsWith("0") && norm.length === 11) {
    const tenDigits = norm.substring(1);
    variants.add(tenDigits);
    variants.add(`+91${tenDigits}`);
    variants.add(`91${tenDigits}`);
  } else if (/^\d{10}$/.test(norm)) {
    // 10 digits
    variants.add(`+91${norm}`);
    variants.add(`91${norm}`);
    variants.add(`0${norm}`);
  }

  return Array.from(variants);
}

/**
 * Validates international phone format (7-15 digits, optional leading +)
 */
export const phoneRegex = /^\+?[0-9]{7,15}$/;

export const phoneSchema = z
  .string()
  .trim()
  .transform((val) => normalizePhone(val) || "")
  .refine(
    (val) => val === "" || phoneRegex.test(val),
    "Invalid phone number format. Must contain 7 to 15 digits."
  );

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Invalid email format")
  .max(255);

/**
 * Customer creation schema
 * Supports customer identification using phone or email without requiring email.
 */
export const createCustomerSchema = z
  .object({
    name: z.string().trim().min(1, "Customer name is required").max(200),
    phone: z.string().trim().optional().nullable(),
    email: z.string().trim().optional().nullable(),
    deduplicate: z.boolean().optional().default(false),
    forceCreate: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    const normPhone = normalizePhone(data.phone);
    const normEmail = data.email?.trim().toLowerCase();

    if (!normPhone && !normEmail) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: "Either a valid phone number or email address is required.",
      });
      return;
    }

    if (normPhone && !phoneRegex.test(normPhone)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: "Invalid phone number format. Must contain 7 to 15 digits.",
      });
    }

    if (normEmail) {
      const emailCheck = z.string().email().safeParse(normEmail);
      if (!emailCheck.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["email"],
          message: "Invalid email format.",
        });
      }
    }
  });

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;

/**
 * Customer update schema
 */
export const updateCustomerSchema = z
  .object({
    name: z.string().trim().min(1, "Customer name is required").max(200).optional(),
    phone: z.string().trim().optional().nullable(),
    email: z.string().trim().optional().nullable(),
    forceUpdate: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.phone !== undefined && data.phone !== null) {
      const normPhone = normalizePhone(data.phone);
      if (normPhone && !phoneRegex.test(normPhone)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["phone"],
          message: "Invalid phone number format. Must contain 7 to 15 digits.",
        });
      }
    }

    if (data.email !== undefined && data.email !== null) {
      const normEmail = data.email.trim().toLowerCase();
      if (normEmail) {
        const emailCheck = z.string().email().safeParse(normEmail);
        if (!emailCheck.success) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["email"],
            message: "Invalid email format.",
          });
        }
      }
    }
  });

export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;

/**
 * Customer address schema
 */
export const customerAddressSchema = z.object({
  fullName: z.string().trim().min(1, "Full name is required").max(200),
  phone: z
    .string()
    .trim()
    .min(5, "Contact phone is required")
    .max(30)
    .transform((val) => normalizePhone(val) || val),
  addressLine1: z.string().trim().min(1, "Address line 1 is required").max(300),
  addressLine2: z.string().trim().max(300).optional().nullable(),
  city: z.string().trim().min(1, "City is required").max(100),
  state: z.string().trim().min(1, "State is required").max(100),
  country: z.string().trim().max(10).default("IN"),
  pincode: z.string().trim().min(3, "Pincode is required").max(20),
  addressType: z.string().trim().max(50).optional().nullable().default("SHIPPING"),
  isDefault: z.boolean().optional().default(false),
});

export type CustomerAddressInput = z.infer<typeof customerAddressSchema>;

export const updateCustomerAddressSchema = customerAddressSchema.partial();
export type UpdateCustomerAddressInput = z.infer<typeof updateCustomerAddressSchema>;

/**
 * Query schema for listing and searching customers
 */
export const listCustomersQuerySchema = z.object({
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(["createdAt", "name", "ordersCount", "totalSpent", "updatedAt"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type ListCustomersQueryInput = z.infer<typeof listCustomersQuerySchema>;

