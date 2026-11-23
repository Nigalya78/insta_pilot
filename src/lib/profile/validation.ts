import { z } from "zod";
import { BusinessCategory, PolicyType } from "@prisma/client";

export const createProfileSchema = z.object({
  businessName: z
    .string()
    .min(2, "Business name must be at least 2 characters")
    .max(100, "Business name cannot exceed 100 characters")
    .trim(),
  businessDescription: z
    .string()
    .max(1000, "Description cannot exceed 1000 characters")
    .optional()
    .or(z.literal("")),
  businessCategory: z.nativeEnum(BusinessCategory).default(BusinessCategory.OTHER),
  businessEmail: z
    .string()
    .email("Invalid email format")
    .optional()
    .or(z.literal("")),
  businessPhone: z
    .string()
    .max(25, "Phone number cannot exceed 25 characters")
    .optional()
    .or(z.literal("")),
  website: z
    .string()
    .url("Invalid website URL format")
    .optional()
    .or(z.literal("")),
  address: z.string().max(255).optional().or(z.literal("")),
  city: z.string().max(100).optional().or(z.literal("")),
  state: z.string().max(100).optional().or(z.literal("")),
  country: z.string().max(50).default("IN"),
  pincode: z.string().max(20).optional().or(z.literal("")),
  currency: z.string().max(10).default("INR"),
  timezone: z.string().max(50).default("Asia/Kolkata"),
  defaultLanguage: z.string().max(10).default("en"),
});

export const updateProfileSchema = createProfileSchema.partial();

export const createPolicySchema = z.object({
  policyType: z.nativeEnum(PolicyType),
  title: z
    .string()
    .min(2, "Policy title must be at least 2 characters")
    .max(100, "Policy title cannot exceed 100 characters")
    .trim(),
  content: z
    .string()
    .min(5, "Policy content must be at least 5 characters")
    .max(10000, "Policy content cannot exceed 10000 characters"),
  isActive: z.boolean().default(true),
});

export const updatePolicySchema = z.object({
  title: z.string().min(2).max(100).trim().optional(),
  content: z.string().min(5).max(10000).optional(),
  isActive: z.boolean().optional(),
});

export type CreateProfileInput = z.infer<typeof createProfileSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type CreatePolicyInput = z.infer<typeof createPolicySchema>;
export type UpdatePolicyInput = z.infer<typeof updatePolicySchema>;

