"use client";

import { useState, useEffect } from "react";
import { CourierProviderType } from "@prisma/client";

interface EligibleOrder {
  id: string;
  orderNumber: string;
  orderStatus: string;
  totalAmount: string | number;
  customer?: {
    name: string;
    phone?: string | null;
  } | null;
  items?: Array<{
    id: string;
    productNameSnapshot: string;
    quantity: number;
    unitPrice: string | number;
  }>;
}

interface CreateShipmentModalProps {
  workspaceSlug: string;
  preselectedOrderId?: string;
  onClose: () => void;
  onSuccess: (newShipment: unknown) => void;
}

export function CreateShipmentModal({
  workspaceSlug,
  preselectedOrderId,
  onClose,
  onSuccess,
}: CreateShipmentModalProps) {
  const [orders, setOrders] = useState<EligibleOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [selectedOrderId, setSelectedOrderId] = useState(preselectedOrderId || "");

  const [weightGrams, setWeightGrams] = useState("500");
  const [lengthCm, setLengthCm] = useState("15");
  const [widthCm, setWidthCm] = useState("10");
  const [heightCm, setHeightCm] = useState("5");
  const [providerType, setProviderType] = useState<CourierProviderType>(
    CourierProviderType.MANUAL
  );
  const [courierName, setCourierName] = useState("Delhivery Surface");
  const autoBook = false;

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Fetch orders that are APPROVED, PROCESSING, or READY_TO_SHIP
    fetch(`/api/workspaces/${encodeURIComponent(workspaceSlug)}/orders?limit=50`)
      .then((res) => res.json())
      .then((data) => {
        const eligible = (data.orders || []).filter((o: { orderStatus: string }) =>
          ["APPROVED", "PROCESSING", "READY_TO_SHIP"].includes(o.orderStatus)
        );
        setOrders(eligible);
        if (!selectedOrderId && eligible.length > 0) {
          setSelectedOrderId(eligible[0].id);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoadingOrders(false));
  }, [workspaceSlug, selectedOrderId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderId) {
      setError("Please select an order to ship");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        orderId: selectedOrderId,
        providerType,
        courierName: courierName || undefined,
        packageDetails: {
          weightGrams: Number(weightGrams) || 500,
          lengthCm: Number(lengthCm) || 15,
          widthCm: Number(widthCm) || 10,
          heightCm: Number(heightCm) || 5,
        },
        autoBook,
      };

      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/shipments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to create shipment");
      }

      const shipment = await res.json();
      onSuccess(shipment);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create shipment");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedOrder = orders.find((o) => o.id === selectedOrderId);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[var(--ip-surface)] rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-[var(--ip-border)]">
        <div className="px-6 py-4 border-b border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] flex items-center justify-between">
          <h3 className="text-base font-bold text-[var(--ip-text)]">
            Create Order Shipment
          </h3>
          <button
            onClick={onClose}
            className="text-[var(--ip-text-muted)] hover:text-[var(--ip-text-secondary)] transition"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
              {error}
            </div>
          )}

          {/* Select Order */}
          <div>
            <label className="block text-xs font-bold text-[var(--ip-text-secondary)] uppercase mb-1">
              Select Ready Order *
            </label>
            {loadingOrders ? (
              <div className="text-xs text-[var(--ip-text-secondary)] py-2">Loading eligible orders...</div>
            ) : orders.length === 0 ? (
              <div className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded border border-amber-200">
                No orders currently in APPROVED, PROCESSING, or READY_TO_SHIP status.
              </div>
            ) : (
              <select
                value={selectedOrderId}
                onChange={(e) => setSelectedOrderId(e.target.value)}
                className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm bg-[var(--ip-surface)]"
                required
              >
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderNumber} • {o.customer?.name || "Customer"} (₹
                    {Number(o.totalAmount).toFixed(2)}) - [{o.orderStatus}]
                  </option>
                ))}
              </select>
            )}
          </div>

          {selectedOrder && (
            <div className="bg-[var(--ip-bg-secondary)] p-3 rounded-lg border border-[var(--ip-border)] text-xs text-[var(--ip-text-secondary)]">
              <span className="font-semibold text-[var(--ip-text)]">Order Items: </span>
              {selectedOrder.items?.map((i) => `${i.productNameSnapshot} (x${i.quantity})`).join(", ") || "All order items"}
            </div>
          )}

          {/* Package Dimensions */}
          <div>
            <label className="block text-xs font-bold text-[var(--ip-text-secondary)] uppercase mb-1">
              Package Weight & Dimensions
            </label>
            <div className="grid grid-cols-4 gap-2">
              <div>
                <span className="text-[10px] text-[var(--ip-text-secondary)] block">Weight (g)</span>
                <input
                  type="number"
                  value={weightGrams}
                  onChange={(e) => setWeightGrams(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[var(--ip-border)] rounded text-sm"
                  required
                />
              </div>
              <div>
                <span className="text-[10px] text-[var(--ip-text-secondary)] block">Length (cm)</span>
                <input
                  type="number"
                  value={lengthCm}
                  onChange={(e) => setLengthCm(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[var(--ip-border)] rounded text-sm"
                  required
                />
              </div>
              <div>
                <span className="text-[10px] text-[var(--ip-text-secondary)] block">Width (cm)</span>
                <input
                  type="number"
                  value={widthCm}
                  onChange={(e) => setWidthCm(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[var(--ip-border)] rounded text-sm"
                  required
                />
              </div>
              <div>
                <span className="text-[10px] text-[var(--ip-text-secondary)] block">Height (cm)</span>
                <input
                  type="number"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[var(--ip-border)] rounded text-sm"
                  required
                />
              </div>
            </div>
          </div>

          {/* Courier Provider Choice */}
          <div>
            <label className="block text-xs font-bold text-[var(--ip-text-secondary)] uppercase mb-1">
              Initial Courier Preference
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center space-x-2 p-2.5 border rounded-lg cursor-pointer hover:bg-[var(--ip-bg-secondary)]">
                <input
                  type="radio"
                  name="provider"
                  checked={providerType === CourierProviderType.MANUAL}
                  onChange={() => setProviderType(CourierProviderType.MANUAL)}
                  className="text-[#833AB4]"
                />
                <span className="text-xs font-medium text-[var(--ip-text)]">Manual / Self Ship</span>
              </label>
              <label className="flex items-center space-x-2 p-2.5 border rounded-lg cursor-pointer hover:bg-[var(--ip-bg-secondary)]">
                <input
                  type="radio"
                  name="provider"
                  checked={providerType === CourierProviderType.SHIPROCKET}
                  onChange={() => setProviderType(CourierProviderType.SHIPROCKET)}
                  className="text-[#833AB4]"
                />
                <span className="text-xs font-medium text-[var(--ip-text)]">Shiprocket</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--ip-text-secondary)] uppercase mb-1">
              Courier Partner / Label
            </label>
            <input
              type="text"
              placeholder="e.g. Delhivery Surface"
              value={courierName}
              onChange={(e) => setCourierName(e.target.value)}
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
              disabled={submitting || orders.length === 0}
              className="px-5 py-2 bg-[#833AB4] text-white rounded-lg text-sm font-semibold hover:bg-[#712F9D] transition"
            >
              {submitting ? "Creating..." : "Create Shipment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
