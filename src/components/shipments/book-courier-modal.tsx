"use client";

import { useState } from "react";
import { CourierProviderType } from "@prisma/client";
import { BookShipmentInput } from "@/lib/logistics/validation";

interface BookCourierModalProps {
  shipmentId: string;
  shipmentNumber: string;
  orderNumber: string;
  recipientPincode: string;
  weightGrams: number;
  workspaceSlug: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function BookCourierModal({
  shipmentId,
  shipmentNumber,
  orderNumber,
  recipientPincode,
  weightGrams,
  workspaceSlug,
  onClose,
  onSuccess,
}: BookCourierModalProps) {
  const [providerType, setProviderType] = useState<CourierProviderType>(
    CourierProviderType.MANUAL
  );
  const [courierName, setCourierName] = useState("Delhivery Surface");
  const [courierCode, setCourierCode] = useState("");
  const [manualTrackingNumber, setManualTrackingNumber] = useState("");
  const [manualTrackingUrl, setManualTrackingUrl] = useState("");
  const [shippingCharge, setShippingCharge] = useState("65");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const payload: BookShipmentInput = {
        providerType,
        courierCode: courierCode || courierName,
        courierName,
        notes: notes || undefined,
        shippingCharge: Number(shippingCharge) || 0,
        manualTrackingNumber:
          providerType === CourierProviderType.MANUAL
            ? manualTrackingNumber || undefined
            : undefined,
        manualTrackingUrl:
          providerType === CourierProviderType.MANUAL
            ? manualTrackingUrl || undefined
            : undefined,
      };

      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/shipments/${shipmentId}/book`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to book courier");
      }

      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to book courier");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[var(--ip-surface)] rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-[var(--ip-border)]">
        <div className="px-6 py-4 border-b border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[var(--ip-text)]">
              Book Courier Shipment
            </h3>
            <p className="text-xs text-[var(--ip-text-secondary)]">
              {shipmentNumber} • Order {orderNumber} • {weightGrams}g to {recipientPincode}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-[var(--ip-text-muted)] hover:text-[var(--ip-text-secondary)] transition"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleBook} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
              {error}
            </div>
          )}

          {/* Provider Selection */}
          <div>
            <label className="block text-xs font-bold text-[var(--ip-text-secondary)] uppercase mb-1">
              Select Courier Integration
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setProviderType(CourierProviderType.MANUAL)}
                className={`p-3 text-left border rounded-lg transition ${
                  providerType === CourierProviderType.MANUAL
                    ? "border-blue-600 bg-blue-50/50 ring-2 ring-blue-600/20"
                    : "border-[var(--ip-border)] hover:border-[var(--ip-border)]"
                }`}
              >
                <div className="font-bold text-sm text-[var(--ip-text)]">Manual / Self Ship</div>
                <div className="text-xs text-[var(--ip-text-secondary)] mt-0.5">
                  Local couriers, direct dispatch, or manual AWB tracking.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setProviderType(CourierProviderType.SHIPROCKET)}
                className={`p-3 text-left border rounded-lg transition ${
                  providerType === CourierProviderType.SHIPROCKET
                    ? "border-blue-600 bg-blue-50/50 ring-2 ring-blue-600/20"
                    : "border-[var(--ip-border)] hover:border-[var(--ip-border)]"
                }`}
              >
                <div className="font-bold text-sm text-[var(--ip-text)]">Shiprocket</div>
                <div className="text-xs text-[var(--ip-text-secondary)] mt-0.5">
                  Automated AWB, label generation & pickup scheduling.
                </div>
              </button>
            </div>
          </div>

          {providerType === CourierProviderType.SHIPROCKET ? (
            <div className="space-y-3 bg-[var(--ip-bg-secondary)] p-3.5 rounded-lg border border-[var(--ip-border)]">
              <div>
                <label className="block text-xs font-bold text-[var(--ip-text-secondary)] uppercase mb-1">
                  Preferred Carrier Partner
                </label>
                <select
                  value={courierName}
                  onChange={(e) => {
                    setCourierName(e.target.value);
                    setCourierCode(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm bg-[var(--ip-surface)]"
                >
                  <option value="Delhivery Surface">Delhivery Surface (Est. ₹65 • 2-3 Days)</option>
                  <option value="Blue Dart Air">Blue Dart Air (Est. ₹110 • 1-2 Days)</option>
                  <option value="DTDC Express">DTDC Express (Est. ₹75 • 3-4 Days)</option>
                  <option value="Shadowfax Surface">Shadowfax Surface (Est. ₹60 • 3-5 Days)</option>
                </select>
              </div>

              <div className="text-xs text-blue-700 bg-blue-50 p-2.5 rounded border border-blue-200">
                Instant booking will generate a compliant AWB tracking code and shipping label link.
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[var(--ip-text-secondary)] uppercase mb-1">
                  Courier / Carrier Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Delhivery, DTDC, India Post, Local Rider"
                  value={courierName}
                  onChange={(e) => setCourierName(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--ip-text-secondary)] uppercase mb-1">
                  Tracking Number (AWB)
                </label>
                <input
                  type="text"
                  placeholder="Leave blank to auto-generate manual code"
                  value={manualTrackingNumber}
                  onChange={(e) => setManualTrackingNumber(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--ip-text-secondary)] uppercase mb-1">
                  Online Tracking URL (Optional)
                </label>
                <input
                  type="url"
                  placeholder="https://track.courier.com/..."
                  value={manualTrackingUrl}
                  onChange={(e) => setManualTrackingUrl(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[var(--ip-text-secondary)] uppercase mb-1">
              Shipping Charge (₹)
            </label>
            <input
              type="number"
              step="0.01"
              value={shippingCharge}
              onChange={(e) => setShippingCharge(e.target.value)}
              className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--ip-text-secondary)] uppercase mb-1">
              Dispatch Instructions / Notes
            </label>
            <input
              type="text"
              placeholder="e.g. Fragile package, handle with care"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
            />
          </div>

          <div className="pt-3 border-t border-[var(--ip-border)] flex justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 bg-[#833AB4] text-white rounded-lg text-sm font-semibold hover:bg-[#712F9D] transition"
            >
              {loading ? "Booking..." : "Confirm & Book Shipment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
