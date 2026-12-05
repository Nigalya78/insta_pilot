import { z } from "zod";

const positiveDecimalRegex = /^\d+(\.\d{1,2})?$/;

export const manualPaymentFormSchema = z.object({
  amount: z
    .string()
    .trim()
    .min(1, "Payment amount is required")
    .refine((v) => positiveDecimalRegex.test(v) && parseFloat(v) > 0, {
      message: "Enter a valid positive amount (e.g. 499.00)",
    }),
  paymentMethod: z.enum([
    "CASH",
    "UPI",
    "BANK_TRANSFER",
    "CARD",
    "COD",
    "OTHER",
  ]),
  transactionReference: z.string().trim().max(100).optional(),
  note: z.string().trim().max(500).optional(),
});

export const refundFormSchema = z.object({
  amount: z
    .string()
    .trim()
    .min(1, "Refund amount is required")
    .refine((v) => positiveDecimalRegex.test(v) && parseFloat(v) > 0, {
      message: "Enter a valid positive amount",
    }),
  reason: z.string().trim().min(1, "Refund reason is required").max(500),
  refundReference: z.string().trim().max(100).optional(),
});

export const deliveryAddressFormSchema = z.object({
  fullName: z.string().trim().min(1, "Recipient name is required").max(200),
  phone: z.string().trim().min(5, "Phone number is required").max(30),
  addressLine1: z.string().trim().min(1, "Address line 1 is required").max(300),
  addressLine2: z.string().trim().max(300).optional(),
  city: z.string().trim().min(1, "City is required").max(100),
  state: z.string().trim().min(1, "State is required").max(100),
  pincode: z.string().trim().min(3, "Pincode is required").max(20),
  country: z.string().trim().min(1).max(10),
});

export type ManualPaymentFormValues = z.infer<typeof manualPaymentFormSchema>;
export type RefundFormValues = z.infer<typeof refundFormSchema>;
export type DeliveryAddressFormValues = z.infer<typeof deliveryAddressFormSchema>;
