/**
 * Logistics & Courier Validation Schemas
 */

import { z } from "zod";
import {
  ShipmentStatus,
  CourierProviderType,
  RateCalculationType,
} from "@prisma/client";

export const packageDetailsSchema = z.object({
  weightGrams: z
    .number()
    .int("Weight must be an integer in grams")
    .positive("Weight must be greater than 0")
    .max(50000, "Maximum supported weight is 50kg (50,000g)"),
  lengthCm: z
    .number()
    .positive("Length must be greater than 0")
    .max(200, "Maximum length is 200cm"),
  widthCm: z
    .number()
    .positive("Width must be greater than 0")
    .max(200, "Maximum width is 200cm"),
  heightCm: z
    .number()
    .positive("Height must be greater than 0")
    .max(200, "Maximum height is 200cm"),
});

export const pickupAddressSchema = z.object({
  companyName: z.string().min(2, "Company name must be at least 2 characters").max(100),
  contactName: z.string().min(2, "Contact name must be at least 2 characters").max(100),
  phone: z.string().regex(/^[0-9+ -]{8,15}$/, "Invalid phone number format"),
  email: z.string().email().optional().or(z.literal("")),
  addressLine1: z.string().min(5, "Address must be at least 5 characters").max(255),
  addressLine2: z.string().max(255).optional(),
  city: z.string().min(2, "City must be at least 2 characters").max(50),
  state: z.string().min(2, "State must be at least 2 characters").max(50),
  pincode: z.string().regex(/^[0-9]{6}$/, "Pincode must be exactly 6 digits"),
  country: z.string().default("IN"),
});

export const shipmentItemInputSchema = z.object({
  orderItemId: z.string().uuid("Invalid orderItemId UUID format"),
  quantity: z.number().int().positive("Quantity must be at least 1"),
});

export const createShipmentSchema = z.object({
  orderId: z.string().uuid("Invalid orderId UUID format"),
  providerType: z.nativeEnum(CourierProviderType).default(CourierProviderType.MANUAL),
  courierName: z.string().max(100).optional(),
  packageDetails: packageDetailsSchema.default({
    weightGrams: 500,
    lengthCm: 15,
    widthCm: 10,
    heightCm: 5,
  }),
  items: z.array(shipmentItemInputSchema).optional(),
  pickupDetails: pickupAddressSchema.optional(),
  shippingCharge: z.number().nonnegative().optional(),
  autoBook: z.boolean().default(false),
});

export const bookShipmentSchema = z.object({
  providerType: z.nativeEnum(CourierProviderType),
  courierCode: z.string().max(50).optional(),
  courierName: z.string().max(100).optional(),
  manualTrackingNumber: z.string().max(100).optional(),
  manualTrackingUrl: z.string().url().max(500).optional().or(z.literal("")),
  shippingCharge: z.number().nonnegative().optional(),
  notes: z.string().max(500).optional(),
});

export const updateTrackingSchema = z.object({
  status: z.nativeEnum(ShipmentStatus),
  location: z.string().max(100).optional(),
  activity: z.string().min(2, "Activity description is required").max(255),
  trackingNumber: z.string().max(100).optional(),
  trackingUrl: z.string().url().max(500).optional().or(z.literal("")),
  eventTimestamp: z.string().datetime().optional(),
});

export const cancelShipmentSchema = z.object({
  reason: z.string().min(3, "Cancellation reason must be at least 3 characters").max(255),
});

export const calculateShippingSchema = z.object({
  deliveryPincode: z.string().regex(/^[0-9]{6}$/, "Pincode must be 6 digits").optional(),
  deliveryState: z.string().max(50).optional(),
  orderSubtotal: z.number().nonnegative().default(0),
  totalWeightGrams: z.number().int().positive().default(500),
});

export const updateShippingConfigSchema = z.object({
  defaultProvider: z.nativeEnum(CourierProviderType).default(CourierProviderType.MANUAL),
  flatRate: z.number().nonnegative().default(0),
  freeShippingThreshold: z.number().nonnegative().nullable().optional(),
  enableFreeShipping: z.boolean().default(false),
  enableWeightTiers: z.boolean().default(false),
  enableZones: z.boolean().default(false),
  defaultWeightGrams: z.number().int().positive().default(500),
  defaultLengthCm: z.number().positive().default(15),
  defaultWidthCm: z.number().positive().default(10),
  defaultHeightCm: z.number().positive().default(5),
  pickupAddress: pickupAddressSchema.optional(),
  shiprocketEmail: z.string().email().optional().or(z.literal("")),
  shiprocketPassword: z.string().min(6).optional().or(z.literal("")),
  isSandbox: z.boolean().default(true),
});

export const shippingRateSchema = z.object({
  zoneId: z.string().uuid().optional().nullable(),
  calculationType: z.nativeEnum(RateCalculationType).default(RateCalculationType.FLAT),
  name: z.string().min(2).max(100),
  minOrderValue: z.number().nonnegative().nullable().optional(),
  maxOrderValue: z.number().nonnegative().nullable().optional(),
  baseWeightGrams: z.number().int().positive().default(500),
  baseRate: z.number().nonnegative(),
  incrementalWeightGrams: z.number().int().positive().default(500),
  incrementalRate: z.number().nonnegative().default(0),
  estimatedDeliveryDaysMin: z.number().int().positive().default(2),
  estimatedDeliveryDaysMax: z.number().int().positive().default(5),
  isActive: z.boolean().default(true),
});

export const shippingOverrideSchema = z.object({
  newShippingAmount: z.number().nonnegative("Shipping amount must not be negative"),
  reason: z.string().min(3, "Override reason must be at least 3 characters").max(255),
});

export type PackageDetailsInput = z.infer<typeof packageDetailsSchema>;
export type PickupAddressInput = z.infer<typeof pickupAddressSchema>;
export type CreateShipmentInput = z.infer<typeof createShipmentSchema>;
export type BookShipmentInput = z.infer<typeof bookShipmentSchema>;
export type UpdateTrackingInput = z.infer<typeof updateTrackingSchema>;
export type CancelShipmentInput = z.infer<typeof cancelShipmentSchema>;
export type CalculateShippingInput = z.infer<typeof calculateShippingSchema>;
export type UpdateShippingConfigInput = z.infer<typeof updateShippingConfigSchema>;
export type ShippingRateInput = z.infer<typeof shippingRateSchema>;
export type ShippingOverrideInput = z.infer<typeof shippingOverrideSchema>;

