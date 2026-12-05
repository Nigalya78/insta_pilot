"use client";

import { useState } from "react";
import { ShipmentStatus } from "@prisma/client";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

interface TrackingEvent {
  id: string;
  status: ShipmentStatus;
  activity: string;
  location?: string | null;
  source: string;
  eventTimestamp: string;
  performedBy?: string | null;
}

export interface ShipmentDetail {
  id: string;
  shipmentNumber: string;
  status: ShipmentStatus;
  providerType: string;
  providerCourierName?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  labelUrl?: string | null;
  manifestUrl?: string | null;
  shippingCharge: string | number;
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  volumetricWeightGrams?: number | null;
  failureReason?: string | null;
  cancellationReason?: string | null;
  bookedAt?: string | null;
  dispatchedAt?: string | null;
  deliveredAt?: string | null;
  deliveryAddressSnapshot: Record<string, string | null | undefined>;
  items: Array<{
    id: string;
    productNameSnapshot: string;
    skuSnapshot: string;
    quantity: number;
    priceSnapshot: string | number;
  }>;
  trackingEvents: TrackingEvent[];
  order?: {
    id: string;
    orderNumber: string;
    orderStatus: string;
    customer?: {
      name: string;
      phone?: string | null;
    } | null;
  } | null;
}

interface ShipmentDetailModalProps {
  shipment: ShipmentDetail;
  workspaceSlug: string;
  onClose: () => void;
  onRefresh: () => void;
}

export function ShipmentDetailModal({
  shipment,
  workspaceSlug,
  onClose,
  onRefresh,
}: ShipmentDetailModalProps) {
  const [activeTab, setActiveTab] = useState<"details" | "timeline" | "update">("details");
  const [updating, setUpdating] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<ShipmentStatus>(ShipmentStatus.IN_TRANSIT);
  const [activityNote, setActivityNote] = useState("");
  const [location, setLocation] = useState("");
  const [error, setError] = useState<string | null>(null);

  const deliveryAddress = shipment.deliveryAddressSnapshot || {};

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activityNote.trim()) {
      setError("Activity description is required");
      return;
    }
    setUpdating(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/shipments/${shipment.id}/track`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: updateStatus,
            activity: activityNote,
            location: location || undefined,
          }),
        }
      );

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to update status");
      }

      onRefresh();
      setActiveTab("timeline");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setUpdating(false);
    }
  };

  const handleCancel = () => {
    setConfirmCancelOpen(true);
  };

  const confirmCancelShipment = async () => {
    setCancelling(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/shipments/${shipment.id}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: "Cancelled by seller via dashboard" }),
        }
      );

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to cancel shipment");
      }

      setConfirmCancelOpen(false);
      onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to cancel shipment");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[var(--ip-surface)] rounded-xl shadow-2xl max-w-2xl w-full overflow-hidden border border-[var(--ip-border)]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <span className="text-lg font-bold text-[var(--ip-text)]">
              {shipment.shipmentNumber}
            </span>
            <span
              className={`px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                shipment.status === "DELIVERED"
                  ? "bg-green-100 text-green-800"
                  : shipment.status === "IN_TRANSIT" || shipment.status === "DISPATCHED"
                  ? "bg-blue-100 text-blue-800"
                  : shipment.status === "BOOKED"
                  ? "bg-indigo-100 text-indigo-800"
                  : shipment.status === "CANCELLED"
                  ? "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {shipment.status.replace("_", " ")}
            </span>
          </div>
          <button
            onClick={onClose}
            className="text-[var(--ip-text-muted)] hover:text-[var(--ip-text-secondary)] transition p-1 rounded-md"
          >
            ×
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[var(--ip-border)] bg-[var(--ip-surface)] px-6">
          <button
            onClick={() => setActiveTab("details")}
            className={`py-3 px-4 text-sm font-medium border-b-2 transition ${
              activeTab === "details"
                ? "border-blue-600 text-[#833AB4] font-semibold"
                : "border-transparent text-[var(--ip-text-secondary)] hover:text-[var(--ip-text-secondary)]"
            }`}
          >
            Package & Recipient
          </button>
          <button
            onClick={() => setActiveTab("timeline")}
            className={`py-3 px-4 text-sm font-medium border-b-2 transition ${
              activeTab === "timeline"
                ? "border-blue-600 text-[#833AB4] font-semibold"
                : "border-transparent text-[var(--ip-text-secondary)] hover:text-[var(--ip-text-secondary)]"
            }`}
          >
            Tracking Timeline ({shipment.trackingEvents?.length || 0})
          </button>
          {shipment.status !== "DELIVERED" && shipment.status !== "CANCELLED" && (
            <button
              onClick={() => setActiveTab("update")}
              className={`py-3 px-4 text-sm font-medium border-b-2 transition ${
                activeTab === "update"
                  ? "border-blue-600 text-[#833AB4] font-semibold"
                  : "border-transparent text-[var(--ip-text-secondary)] hover:text-[var(--ip-text-secondary)]"
              }`}
            >
              Update Status
            </button>
          )}
        </div>

        {/* Modal Content */}
        <div className="p-6 max-h-[70vh] overflow-y-auto">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
              {error}
            </div>
          )}

          {activeTab === "details" && (
            <div className="space-y-6">
              {/* Courier & Tracking Details */}
              <div className="bg-[var(--ip-bg-secondary)] p-4 rounded-lg border border-[var(--ip-border)]">
                <h4 className="text-xs font-bold text-[var(--ip-text-secondary)] uppercase tracking-wider mb-2">
                  Carrier Information
                </h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-[var(--ip-text-secondary)]">Provider:</span>{" "}
                    <span className="font-semibold text-[var(--ip-text)]">
                      {shipment.providerCourierName || shipment.providerType}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--ip-text-secondary)]">Tracking (AWB):</span>{" "}
                    <span className="font-semibold font-mono text-[var(--ip-text)]">
                      {shipment.trackingNumber || "Pending Booking"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--ip-text-secondary)]">Shipping Cost:</span>{" "}
                    <span className="font-semibold text-[var(--ip-text)]">
                      ₹{Number(shipment.shippingCharge).toFixed(2)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--ip-text-secondary)]">Order:</span>{" "}
                    <span className="font-semibold text-[#833AB4]">
                      {shipment.order?.orderNumber}
                    </span>
                  </div>
                </div>

                {shipment.labelUrl && (
                  <div className="mt-3 pt-3 border-t border-[var(--ip-border)]">
                    <a
                      href={shipment.labelUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-xs font-semibold text-[#833AB4] hover:underline"
                    >
                      Download Shipping Label / AWB PDF
                    </a>
                  </div>
                )}
              </div>

              {/* Package Specs */}
              <div>
                <h4 className="text-xs font-bold text-[var(--ip-text-secondary)] uppercase tracking-wider mb-2">
                  Package Dimensions & Weight
                </h4>
                <div className="grid grid-cols-4 gap-2 bg-[var(--ip-surface)] p-3 border border-[var(--ip-border)] rounded-lg text-center text-sm">
                  <div>
                    <span className="text-xs text-[var(--ip-text-secondary)] block">Weight</span>
                    <span className="font-bold text-[var(--ip-text)]">{shipment.weightGrams}g</span>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--ip-text-secondary)] block">Length</span>
                    <span className="font-bold text-[var(--ip-text)]">{shipment.lengthCm} cm</span>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--ip-text-secondary)] block">Width</span>
                    <span className="font-bold text-[var(--ip-text)]">{shipment.widthCm} cm</span>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--ip-text-secondary)] block">Height</span>
                    <span className="font-bold text-[var(--ip-text)]">{shipment.heightCm} cm</span>
                  </div>
                </div>
              </div>

              {/* Delivery Address */}
              <div>
                <h4 className="text-xs font-bold text-[var(--ip-text-secondary)] uppercase tracking-wider mb-2">
                  Recipient & Address Snapshot
                </h4>
                <div className="p-3 border border-[var(--ip-border)] rounded-lg text-sm bg-[var(--ip-surface)] space-y-1">
                  <p className="font-bold text-[var(--ip-text)]">{deliveryAddress.fullName}</p>
                  <p className="text-[var(--ip-text-secondary)]">{deliveryAddress.phone}</p>
                  <p className="text-[var(--ip-text-secondary)]">
                    {deliveryAddress.addressLine1}
                    {deliveryAddress.addressLine2 ? `, ${deliveryAddress.addressLine2}` : ""}
                  </p>
                  <p className="text-[var(--ip-text-secondary)]">
                    {deliveryAddress.city}, {deliveryAddress.state} -{" "}
                    <span className="font-semibold text-[var(--ip-text)]">
                      {deliveryAddress.pincode}
                    </span>
                  </p>
                </div>
              </div>

              {/* Items in this Shipment */}
              <div>
                <h4 className="text-xs font-bold text-[var(--ip-text-secondary)] uppercase tracking-wider mb-2">
                  Items in this Shipment ({shipment.items?.length || 0})
                </h4>
                <div className="divide-y divide-[var(--ip-divider)] border border-[var(--ip-border)] rounded-lg overflow-hidden">
                  {shipment.items?.map((item) => (
                    <div key={item.id} className="p-3 flex justify-between items-center text-sm">
                      <div>
                        <p className="font-medium text-[var(--ip-text)]">{item.productNameSnapshot}</p>
                        <p className="text-xs text-[var(--ip-text-secondary)] font-mono">SKU: {item.skuSnapshot}</p>
                      </div>
                      <div className="text-right">
                        <span className="font-semibold text-[var(--ip-text)]">Qty: {item.quantity}</span>
                        <p className="text-xs text-[var(--ip-text-secondary)]">₹{Number(item.priceSnapshot).toFixed(2)} ea</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Cancellation button if eligible */}
              {shipment.status !== "DELIVERED" && shipment.status !== "CANCELLED" && (
                <div className="pt-2 flex justify-end">
                  <button
                    onClick={handleCancel}
                    disabled={cancelling}
                    className="text-xs text-red-600 hover:text-red-700 font-semibold border border-red-200 px-3 py-1.5 rounded-lg hover:bg-red-50 transition"
                  >
                    {cancelling ? "Cancelling..." : "Cancel Shipment"}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === "timeline" && (
            <div className="space-y-4">
              <div className="relative pl-6 space-y-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-[var(--ip-border)]">
                {shipment.trackingEvents?.map((event) => (
                  <div key={event.id} className="relative">
                    <div className="absolute -left-6 top-1 w-4 h-4 rounded-full border-2 border-white bg-[#833AB4] shadow-xs" />
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-sm text-[var(--ip-text)]">
                          {event.status.replace("_", " ")}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-medium ${
                            event.source === "MANUAL"
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-blue-50 text-blue-700 border border-blue-200"
                          }`}
                        >
                          {event.source}
                        </span>
                        {event.location && (
                          <span className="text-xs text-[var(--ip-text-secondary)]">{event.location}</span>
                        )}
                      </div>
                      <p className="text-sm text-[var(--ip-text-secondary)] mt-0.5">{event.activity}</p>
                      <p className="text-[11px] text-[var(--ip-text-muted)] mt-1">
                        {new Date(event.eventTimestamp).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "update" && (
            <form onSubmit={handleUpdateStatus} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[var(--ip-text-secondary)] uppercase mb-1">
                  New Tracking Status
                </label>
                <select
                  value={updateStatus}
                  onChange={(e) => setUpdateStatus(e.target.value as ShipmentStatus)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm bg-[var(--ip-surface)]"
                >
                  <option value={ShipmentStatus.DISPATCHED}>DISPATCHED (Picked up from warehouse)</option>
                  <option value={ShipmentStatus.IN_TRANSIT}>IN_TRANSIT (On the way)</option>
                  <option value={ShipmentStatus.OUT_FOR_DELIVERY}>OUT_FOR_DELIVERY (With courier agent)</option>
                  <option value={ShipmentStatus.DELIVERED}>DELIVERED (Handed over to customer)</option>
                  <option value={ShipmentStatus.EXCEPTION}>EXCEPTION (Delivery delay or issue)</option>
                  <option value={ShipmentStatus.RTO_INITIATED}>RTO_INITIATED (Return to origin)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--ip-text-secondary)] uppercase mb-1">
                  Current Location / Hub
                </label>
                <input
                  type="text"
                  placeholder="e.g. Bangalore Sorting Hub"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--ip-text-secondary)] uppercase mb-1">
                  Activity Description *
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Package arrived at local delivery station"
                  value={activityNote}
                  onChange={(e) => setActivityNote(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("timeline")}
                  className="px-4 py-2 text-sm text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="px-4 py-2 bg-[#833AB4] text-white rounded-lg text-sm font-semibold hover:bg-[#712F9D] transition"
                >
                  {updating ? "Saving..." : "Record Status Update"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmCancelOpen}
        title="Cancel Shipment"
        description="Are you sure you want to cancel this shipment? The courier booking will be marked as cancelled."
        confirmLabel="Cancel Shipment"
        loading={cancelling}
        onConfirm={confirmCancelShipment}
        onClose={() => setConfirmCancelOpen(false)}
      />
    </div>
  );
}
