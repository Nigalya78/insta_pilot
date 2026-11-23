/**
 * Manual Courier Provider Adapter
 * For sellers using local couriers, self-shipment, or unintegrated logistics partners.
 */

import {
  CourierProviderAdapter,
  CourierBookingRequest,
  CourierBookingResponse,
  CourierServiceabilityRequest,
  CourierServiceabilityResponse,
  CourierTrackingResponse,
  CourierProviderType,
  ShipmentStatus,
  TrackingSource,
} from "../types";

export class ManualCourierProvider implements CourierProviderAdapter {
  readonly providerType = CourierProviderType.MANUAL;
  readonly name = "Manual Courier / Self Ship";

  async checkServiceability(
    _req: CourierServiceabilityRequest
  ): Promise<CourierServiceabilityResponse> {
    void _req;
    return {
      isServiceable: true,
      availableCouriers: [
        {
          courierId: "manual-standard",
          courierName: "Manual Courier / Standard Delivery",
          rate: 50,
          estimatedDays: 3,
          etdText: "3-5 Business Days",
          isCodSupported: true,
        },
      ],
      recommendedCourier: {
        courierId: "manual-standard",
        courierName: "Manual Courier / Standard Delivery",
        rate: 50,
        estimatedDays: 3,
        etdText: "3-5 Business Days",
        isCodSupported: true,
      },
      message: "Manual delivery is universally supported across all pincodes.",
    };
  }

  async bookShipment(
    req: CourierBookingRequest
  ): Promise<CourierBookingResponse> {
    const courierName = req.courierCode || "Self Ship / Manual Courier";
    // If trackingNumber is not passed in notes, generate a manual AWB
    const trackingNumber = `MANUAL-${req.shipmentNumber}-${Date.now().toString().slice(-6)}`;

    return {
      success: true,
      trackingNumber,
      courierName,
      providerShipmentId: `MANUAL_SHP_${req.shipmentNumber}`,
      providerOrderId: `MANUAL_ORD_${req.orderNumber}`,
      rateCharged: 0,
      rawResponse: {
        provider: "MANUAL",
        bookedAt: new Date().toISOString(),
        shipmentNumber: req.shipmentNumber,
      },
    };
  }

  async trackShipment(
    trackingNumber: string,
    metadata?: Record<string, unknown>
  ): Promise<CourierTrackingResponse> {
    const status = (metadata?.currentStatus as ShipmentStatus) || ShipmentStatus.BOOKED;

    return {
      trackingNumber,
      courierName: (metadata?.courierName as string) || "Manual Delivery",
      currentStatus: status,
      events: [
        {
          status: ShipmentStatus.BOOKED,
          activity: "Shipment details entered manually by seller",
          source: TrackingSource.MANUAL,
          timestamp: new Date(),
        },
      ],
      rawResponse: {
        source: "MANUAL",
        trackingNumber,
      },
    };
  }

  async cancelShipment(
    trackingNumber: string,
    reason?: string
  ): Promise<{ success: boolean; message: string }> {
    return {
      success: true,
      message: `Manual shipment '${trackingNumber}' marked as cancelled. Reason: ${reason || "User requested"}`,
    };
  }
}
