import { z } from "zod";

export const createCustomerFormSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required").max(200),
  phone: z.string().trim().max(30).optional(),
  email: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
      message: "Enter a valid email address",
    }),
  notes: z.string().trim().max(1000).optional(),
});

export const customerAddressFormSchema = z.object({
  label: z.string().trim().max(50).optional(),
  fullName: z.string().trim().min(1, "Recipient name is required").max(200),
  phone: z.string().trim().min(5, "Contact phone is required").max(30),
  addressLine1: z.string().trim().min(1, "Address line 1 is required").max(300),
  addressLine2: z.string().trim().max(300).optional(),
  city: z.string().trim().min(1, "City is required").max(100),
  state: z.string().trim().min(1, "State is required").max(100),
  pincode: z.string().trim().min(3, "Pincode is required").max(20),
  country: z.string().trim().min(1).max(10),
  isDefault: z.boolean(),
});

export type CreateCustomerFormValues = z.infer<typeof createCustomerFormSchema>;
export type CustomerAddressFormValues = z.infer<typeof customerAddressFormSchema>;
