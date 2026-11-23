/**
 * InstaPilot Logistics, Shipping & Courier Management Types
 */

import {
  ShipmentStatus,
  CourierProviderType,
  TrackingSource,
  RateCalculationType,
  Prisma,
} from "@prisma/client";

export {
  ShipmentStatus,
  CourierProviderType,
  TrackingSource,
  RateCalculationType,
};

export interface DeliveryAddressSnapshot {
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  state: string;
  pincode: string;
  country: string;
  addressType?: string | null;
}

export interface PickupAddressSnapshot {
  companyName: string;
  contactName: string;
  phone: string;
  email?: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

export interface PackageDetails {
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  volumetricWeightGrams?: number;
}

export interface ShipmentItemInput {
  orderItemId: string;
  quantity: number;
}

export interface CalculatedShippingRate {
  shippingCharge: Prisma.Decimal;
  ruleName: string;
  calculationType: RateCalculationType;
  isFreeShipping: boolean;
  zoneName?: string | null;
  estimatedDeliveryDaysMin: number;
  estimatedDeliveryDaysMax: number;
  breakdown?: {
    baseRate: Prisma.Decimal;
    weightCharge: Prisma.Decimal;
    zoneCharge: Prisma.Decimal;
    discount: Prisma.Decimal;
  };
}

export interface CourierServiceabilityRequest {
  pickupPincode: string;
  deliveryPincode: string;
  weightGrams: number;
  isCod?: boolean;
  orderValue?: number;
}

export interface CourierServiceabilityOption {
  courierId: string;
  courierName: string;
  rate: number;
  estimatedDays: number;
  etdText?: string;
  isCodSupported: boolean;
}

export interface CourierServiceabilityResponse {
  isServiceable: boolean;
  availableCouriers: CourierServiceabilityOption[];
  recommendedCourier?: CourierServiceabilityOption;
  message?: string;
}

export interface CourierBookingRequest {
  shipmentNumber: string;
  orderNumber: string;
  pickupAddress: PickupAddressSnapshot;
  deliveryAddress: DeliveryAddressSnapshot;
  packageDetails: PackageDetails;
  items: Array<{
    name: string;
    sku: string;
    quantity: number;
    price: number;
  }>;
  subtotal: number;
  paymentMethod: "COD" | "PREPAID";
  courierCode?: string;
  notes?: string;
}

export interface CourierBookingResponse {
  success: boolean;
  trackingNumber: string;
  courierName: string;
  providerShipmentId?: string;
  providerOrderId?: string;
  labelUrl?: string;
  manifestUrl?: string;
  routingCode?: string;
  estimatedDeliveryDate?: Date;
  rateCharged?: number;
  rawResponse?: Record<string, unknown>;
  error?: string;
}

export interface CourierTrackingEvent {
  status: ShipmentStatus;
  rawStatus?: string;
  location?: string;
  activity: string;
  source: TrackingSource;
  timestamp: Date;
  metadata?: Record<string, unknown>;
}

export interface CourierTrackingResponse {
  trackingNumber: string;
  courierName: string;
  currentStatus: ShipmentStatus;
  events: CourierTrackingEvent[];
  estimatedDeliveryDate?: Date;
  origin?: string;
  destination?: string;
  rawResponse?: Record<string, unknown>;
}

export interface CourierProviderAdapter {
  readonly providerType: CourierProviderType;
  readonly name: string;

  checkServiceability(
    req: CourierServiceabilityRequest
  ): Promise<CourierServiceabilityResponse>;

  bookShipment(
    req: CourierBookingRequest
  ): Promise<CourierBookingResponse>;

  trackShipment(
    trackingNumber: string,
    metadata?: Record<string, unknown>
  ): Promise<CourierTrackingResponse>;

  cancelShipment(
    trackingNumber: string,
    reason?: string
  ): Promise<{ success: boolean; message: string }>;
}

