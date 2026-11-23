/**
 * Shiprocket Courier Provider Adapter
 * Integrates with Shiprocket API v2 for automated shipping, AWB assignment, and tracking.
 * Includes sandbox mode for development and testing without live credentials.
 */

import {
  CourierProviderAdapter,
  CourierBookingRequest,
  CourierBookingResponse,
  CourierServiceabilityRequest,
  CourierServiceabilityResponse,
  CourierTrackingResponse,
  CourierTrackingEvent,
  CourierProviderType,
  ShipmentStatus,
  TrackingSource,
} from "../types";

export interface ShiprocketCredentials {
  email?: string | null;
  password?: string | null;
  token?: string | null;
  tokenExpiry?: Date | null;
  isSandbox?: boolean;
}

export class ShiprocketCourierProvider implements CourierProviderAdapter {
  readonly providerType = CourierProviderType.SHIPROCKET;
  readonly name = "Shiprocket Logistics";

  private baseUrl = "https://apiv2.shiprocket.in/v1/external";
  private credentials: ShiprocketCredentials;

  constructor(credentials: ShiprocketCredentials = {}) {
    this.credentials = {
      isSandbox: credentials.isSandbox ?? true,
      email: credentials.email || process.env.SHIPROCKET_EMAIL,
      password: credentials.password || process.env.SHIPROCKET_PASSWORD,
      token: credentials.token,
      tokenExpiry: credentials.tokenExpiry,
    };
  }

  /**
   * Securely authenticates or uses valid cached JWT token
   */
  private async getAuthToken(): Promise<string> {
    // If token exists and has not expired, reuse it
    if (
      this.credentials.token &&
      this.credentials.tokenExpiry &&
      new Date() < this.credentials.tokenExpiry
    ) {
      return this.credentials.token;
    }

    // In sandbox mode without live credentials, return mock token
    if (this.credentials.isSandbox && (!this.credentials.email || !this.credentials.password)) {
      return "mock_sandbox_shiprocket_jwt_token";
    }

    if (!this.credentials.email || !this.credentials.password) {
      throw new Error(
        "Shiprocket credentials missing. Please configure Shiprocket Email and Password in workspace settings."
      );
    }

    try {
      const response = await fetch(`${this.baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: this.credentials.email,
          password: this.credentials.password,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          `Shiprocket authentication failed (${response.status}): ${
            errorData.message || response.statusText
          }`
        );
      }

      const data = await response.json();
      this.credentials.token = data.token;
      // Tokens typically last 10 days; set expiry for 9 days
      this.credentials.tokenExpiry = new Date(Date.now() + 9 * 24 * 60 * 60 * 1000);
      return data.token;
    } catch (err: unknown) {
      if (this.credentials.isSandbox) {
        return "mock_sandbox_shiprocket_jwt_token";
      }
      throw err;
    }
  }

  /**
   * Check pincode serviceability and available couriers
   */
  async checkServiceability(
    req: CourierServiceabilityRequest
  ): Promise<CourierServiceabilityResponse> {
    // In sandbox or simulated mode
    if (this.credentials.isSandbox || !this.credentials.email) {
      const isMetropolitan = ["110001", "400001", "560001", "600001", "700001"].includes(
        req.deliveryPincode
      );
      const baseRate = isMetropolitan ? 65 : 85;
      const weightKgs = req.weightGrams / 1000;
      const rate = Math.round(baseRate + Math.max(0, weightKgs - 0.5) * 45);

      const couriers = [
        {
          courierId: "24",
          courierName: "Delhivery Surface",
          rate,
          estimatedDays: isMetropolitan ? 2 : 4,
          etdText: isMetropolitan ? "2 Days" : "4 Days",
          isCodSupported: true,
        },
        {
          courierId: "33",
          courierName: "Blue Dart Air",
          rate: rate + 35,
          estimatedDays: isMetropolitan ? 1 : 2,
          etdText: isMetropolitan ? "Next Day" : "2 Days",
          isCodSupported: true,
        },
        {
          courierId: "51",
          courierName: "DTDC Express",
          rate: rate - 5,
          estimatedDays: isMetropolitan ? 3 : 5,
          etdText: isMetropolitan ? "3 Days" : "5 Days",
          isCodSupported: false,
        },
      ];

      return {
        isServiceable: true,
        availableCouriers: couriers,
        recommendedCourier: couriers[0],
        message: "Pincode is fully serviceable by Shiprocket partners.",
      };
    }

    const token = await this.getAuthToken();
    const query = new URLSearchParams({
      pickup_postcode: req.pickupPincode,
      delivery_postcode: req.deliveryPincode,
      weight: (req.weightGrams / 1000).toFixed(2),
      cod: req.isCod ? "1" : "0",
    });

    const response = await fetch(
      `${this.baseUrl}/courier/serviceability/?${query.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      }
    );

    if (!response.ok) {
      return {
        isServiceable: false,
        availableCouriers: [],
        message: `Serviceability check failed (${response.status}).`,
      };
    }

    const data = await response.json();
    const couriersList = data.data?.available_courier_companies || [];

    const normalized = couriersList.map((c: Record<string, unknown>) => ({
      courierId: String(c.courier_company_id),
      courierName: String(c.courier_name || "Shiprocket Partner"),
      rate: Number(c.rate) || 0,
      estimatedDays: Number(c.estimated_delivery_days) || 3,
      etdText: (c.etd as string) || undefined,
      isCodSupported: c.cod === 1,
    }));

    return {
      isServiceable: normalized.length > 0,
      availableCouriers: normalized,
      recommendedCourier: normalized[0],
      message: normalized.length > 0 ? "Pincode serviceable" : "Pincode not serviceable",
    };
  }

  /**
   * Books shipment via Shiprocket
   */
  async bookShipment(req: CourierBookingRequest): Promise<CourierBookingResponse> {
    if (this.credentials.isSandbox || !this.credentials.email) {
      // Deterministic realistic sandbox booking
      const trackingNumber = `SR${Math.floor(1000000000 + Math.random() * 9000000000)}`;
      const providerShipmentId = `SR_SHP_${Math.floor(100000 + Math.random() * 900000)}`;
      const providerOrderId = `SR_ORD_${Math.floor(100000 + Math.random() * 900000)}`;

      return {
        success: true,
        trackingNumber,
        courierName: req.courierCode || "Delhivery Surface (Shiprocket)",
        providerShipmentId,
        providerOrderId,
        labelUrl: `https://shiprocket.co/mock-label/${trackingNumber}.pdf`,
        manifestUrl: `https://shiprocket.co/mock-manifest/${trackingNumber}.pdf`,
        rateCharged: 75.0,
        estimatedDeliveryDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        rawResponse: {
          status: 1,
          status_code: 1,
          order_id: providerOrderId,
          shipment_id: providerShipmentId,
          awb_code: trackingNumber,
          courier_name: req.courierCode || "Delhivery Surface",
          mode: "SANDBOX_SIMULATION",
        },
      };
    }

    const token = await this.getAuthToken();

    // 1. Create Adhoc Order in Shiprocket
    const orderPayload = {
      order_id: req.shipmentNumber,
      order_date: new Date().toISOString().split("T")[0],
      pickup_location: req.pickupAddress.companyName || "Primary",
      billing_customer_name: req.deliveryAddress.fullName,
      billing_last_name: "",
      billing_address: req.deliveryAddress.addressLine1,
      billing_address_2: req.deliveryAddress.addressLine2 || "",
      billing_city: req.deliveryAddress.city,
      billing_pincode: req.deliveryAddress.pincode,
      billing_state: req.deliveryAddress.state,
      billing_country: req.deliveryAddress.country || "India",
      billing_email: req.pickupAddress.email || "customer@instapilot.shop",
      billing_phone: req.deliveryAddress.phone,
      shipping_is_billing: true,
      order_items: req.items.map((item) => ({
        name: item.name,
        sku: item.sku,
        units: item.quantity,
        selling_price: item.price,
      })),
      payment_method: req.paymentMethod === "COD" ? "COD" : "Prepaid",
      sub_total: req.subtotal,
      length: req.packageDetails.lengthCm,
      breadth: req.packageDetails.widthCm,
      height: req.packageDetails.heightCm,
      weight: (req.packageDetails.weightGrams / 1000).toFixed(2),
    };

    const orderRes = await fetch(`${this.baseUrl}/orders/create/adhoc`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(orderPayload),
    });

    if (!orderRes.ok) {
      const err = await orderRes.json().catch(() => ({}));
      return {
        success: false,
        trackingNumber: "",
        courierName: "Shiprocket",
        error: `Shiprocket order creation failed: ${err.message || orderRes.statusText}`,
      };
    }

    const orderData = await orderRes.json();
    const shipmentId = orderData.shipment_id;
    const providerOrderId = String(orderData.order_id);

    // 2. Assign AWB
    const awbRes = await fetch(`${this.baseUrl}/courier/assign/awb`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        shipment_id: shipmentId,
        courier_id: req.courierCode || undefined,
      }),
    });

    if (!awbRes.ok) {
      const err = await awbRes.json().catch(() => ({}));
      return {
        success: false,
        trackingNumber: "",
        courierName: "Shiprocket",
        providerShipmentId: String(shipmentId),
        providerOrderId,
        error: `AWB assignment failed: ${err.message || awbRes.statusText}`,
      };
    }

    const awbData = await awbRes.json();
    const awbCode = awbData.response?.data?.awb_code;

    return {
      success: true,
      trackingNumber: awbCode,
      courierName: awbData.response?.data?.courier_name || "Shiprocket Courier",
      providerShipmentId: String(shipmentId),
      providerOrderId,
      labelUrl: awbData.response?.data?.label_url,
      manifestUrl: awbData.response?.data?.manifest_url,
      rawResponse: awbData,
    };
  }

  /**
   * Retrieves and normalizes tracking information
   */
  async trackShipment(
    trackingNumber: string,
    metadata?: Record<string, unknown>
  ): Promise<CourierTrackingResponse> {
    if (this.credentials.isSandbox || !this.credentials.email) {
      const currentStatus = (metadata?.currentStatus as ShipmentStatus) || ShipmentStatus.IN_TRANSIT;
      return {
        trackingNumber,
        courierName: (metadata?.courierName as string) || "Shiprocket Express",
        currentStatus,
        origin: "Bengaluru, KA",
        destination: "Mumbai, MH",
        events: [
          {
            status: ShipmentStatus.BOOKED,
            rawStatus: "AWB Assigned",
            location: "Origin Hub",
            activity: "Shipment manifested and booked with carrier",
            source: TrackingSource.PROVIDER,
            timestamp: new Date(Date.now() - 24 * 60 * 60 * 1000),
          },
          {
            status: ShipmentStatus.DISPATCHED,
            rawStatus: "Picked Up",
            location: "Origin Sorting Facility",
            activity: "Package received and sorted for linehaul transit",
            source: TrackingSource.PROVIDER,
            timestamp: new Date(Date.now() - 16 * 60 * 60 * 1000),
          },
          {
            status: ShipmentStatus.IN_TRANSIT,
            rawStatus: "In Transit",
            location: "Intermediate Hub",
            activity: "In transit to destination facility",
            source: TrackingSource.PROVIDER,
            timestamp: new Date(Date.now() - 4 * 60 * 60 * 1000),
          },
        ],
        rawResponse: {
          mockSandbox: true,
          trackingNumber,
        },
      };
    }

    const token = await this.getAuthToken();
    const response = await fetch(`${this.baseUrl}/courier/track/awb/${trackingNumber}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to track shipment ${trackingNumber} (${response.status})`);
    }

    const data = await response.json();
    const trackData = data.tracking_data || {};
    const activities = trackData.shipment_track_activities || [];

    const events: CourierTrackingEvent[] = activities.map((act: Record<string, unknown>) => ({
      status: this.normalizeShiprocketStatus(
        (act["sr-status-label"] as string) || (act.activity as string) || ""
      ),
      rawStatus: ((act["sr-status-label"] as string) || (act.status as string)) ?? undefined,
      location: (act.location as string) ?? undefined,
      activity: String(act.activity || "Package update"),
      source: TrackingSource.PROVIDER,
      timestamp: new Date((act.date as string) || Date.now()),
    }));

    return {
      trackingNumber,
      courierName: trackData.courier_name || "Shiprocket Partner",
      currentStatus: this.normalizeShiprocketStatus(trackData.shipment_status),
      events,
      origin: trackData.origin,
      destination: trackData.destination,
      estimatedDeliveryDate: trackData.etd ? new Date(trackData.etd) : undefined,
      rawResponse: data,
    };
  }

  /**
   * Cancel shipment in Shiprocket
   */
  async cancelShipment(
    trackingNumber: string,
    reason?: string
  ): Promise<{ success: boolean; message: string }> {
    if (this.credentials.isSandbox || !this.credentials.email) {
      return {
        success: true,
        message: `Shiprocket shipment ${trackingNumber} cancelled successfully (Sandbox). Reason: ${
          reason || "User requested"
        }`,
      };
    }

    const token = await this.getAuthToken();
    const response = await fetch(`${this.baseUrl}/orders/cancel/shipment/awbs`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ awbs: [trackingNumber] }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      return {
        success: false,
        message: `Shiprocket cancellation failed: ${err.message || response.statusText}`,
      };
    }

    return {
      success: true,
      message: `Shiprocket shipment ${trackingNumber} cancelled successfully`,
    };
  }

  /**
   * Normalizes Shiprocket status strings/codes to InstaPilot's ShipmentStatus enum
   */
  private normalizeShiprocketStatus(status: string | number): ShipmentStatus {
    const s = String(status).toUpperCase();
    if (s.includes("DELIVERED")) return ShipmentStatus.DELIVERED;
    if (s.includes("OUT FOR DELIVERY") || s.includes("OFD")) return ShipmentStatus.OUT_FOR_DELIVERY;
    if (s.includes("IN TRANSIT") || s.includes("REACHED") || s.includes("DISPATCHED"))
      return ShipmentStatus.IN_TRANSIT;
    if (s.includes("PICKED UP") || s.includes("MANIFESTED")) return ShipmentStatus.DISPATCHED;
    if (s.includes("AWB ASSIGNED") || s.includes("BOOKED")) return ShipmentStatus.BOOKED;
    if (s.includes("CANCEL")) return ShipmentStatus.CANCELLED;
    if (s.includes("RTO DELIVERED")) return ShipmentStatus.RTO_DELIVERED;
    if (s.includes("RTO") || s.includes("RETURN")) return ShipmentStatus.RTO_INITIATED;
    if (s.includes("UNDELIVERED") || s.includes("EXCEPTION") || s.includes("FAILED"))
      return ShipmentStatus.EXCEPTION;
    return ShipmentStatus.PENDING_BOOKING;
  }
}
