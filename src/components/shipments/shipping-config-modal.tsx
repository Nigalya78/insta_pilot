"use client";

import { useState, useEffect } from "react";
import { UpdateShippingConfigInput } from "@/lib/logistics/validation";

interface ShippingConfigModalProps {
  workspaceSlug: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function ShippingConfigModal({
  workspaceSlug,
  onClose,
  onSuccess,
}: ShippingConfigModalProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [flatRate, setFlatRate] = useState("50");
  const [enableFreeShipping, setEnableFreeShipping] = useState(false);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState("999");
  const [enableWeightTiers, setEnableWeightTiers] = useState(false);
  const [enableZones, setEnableZones] = useState(false);
  const [defaultWeightGrams, setDefaultWeightGrams] = useState("500");

  // Shiprocket
  const [shiprocketEmail, setShiprocketEmail] = useState("");
  const [shiprocketPassword, setShiprocketPassword] = useState("");
  const [isSandbox, setIsSandbox] = useState(true);
  const [hasShiprocketPassword, setHasShiprocketPassword] = useState(false);

  // Pickup Address
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [pincode, setPincode] = useState("");

  useEffect(() => {
    fetch(`/api/workspaces/${encodeURIComponent(workspaceSlug)}/shipping/config`)
      .then((res) => res.json())
      .then((data) => {
        if (data) {
          setFlatRate(String(data.flatRate || "50"));
          setEnableFreeShipping(Boolean(data.enableFreeShipping));
          setFreeShippingThreshold(String(data.freeShippingThreshold || "999"));
          setEnableWeightTiers(Boolean(data.enableWeightTiers));
          setEnableZones(Boolean(data.enableZones));
          setDefaultWeightGrams(String(data.defaultWeightGrams || "500"));
          setShiprocketEmail(data.shiprocketEmail || "");
          setIsSandbox(data.isSandbox ?? true);
          setHasShiprocketPassword(Boolean(data.hasShiprocketPassword));

          if (data.pickupAddress) {
            setCompanyName(data.pickupAddress.companyName || "");
            setContactName(data.pickupAddress.contactName || "");
            setPhone(data.pickupAddress.phone || "");
            setAddressLine1(data.pickupAddress.addressLine1 || "");
            setCity(data.pickupAddress.city || "");
            setState(data.pickupAddress.state || "");
            setPincode(data.pickupAddress.pincode || "");
          }
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [workspaceSlug]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const payload: UpdateShippingConfigInput = {
        defaultProvider: "MANUAL",
        flatRate: Number(flatRate) || 0,
        enableFreeShipping,
        freeShippingThreshold: enableFreeShipping ? Number(freeShippingThreshold) || 0 : null,
        enableWeightTiers,
        enableZones,
        defaultWeightGrams: Number(defaultWeightGrams) || 500,
        defaultLengthCm: 15,
        defaultWidthCm: 10,
        defaultHeightCm: 5,
        shiprocketEmail: shiprocketEmail || undefined,
        shiprocketPassword: shiprocketPassword || undefined,
        isSandbox,
        pickupAddress:
          companyName && addressLine1 && pincode
            ? {
                companyName,
                contactName: contactName || "Store Dispatcher",
                phone: phone || "9999999999",
                addressLine1,
                city: city || "Bengaluru",
                state: state || "Karnataka",
                pincode,
                country: "IN",
              }
            : undefined,
      };

      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/shipping/config`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to update configuration");
      }

      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update configuration");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[var(--ip-surface)] rounded-xl shadow-2xl max-w-xl w-full overflow-hidden border border-[var(--ip-border)]">
        <div className="px-6 py-4 border-b border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] flex items-center justify-between">
          <h3 className="text-base font-bold text-[var(--ip-text)]">
            Logistics & Shipping Configuration
          </h3>
          <button
            onClick={onClose}
            className="text-[var(--ip-text-muted)] hover:text-[var(--ip-text-secondary)] transition"
          >
            ×
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-[var(--ip-text-secondary)]">
            Loading shipping configuration...
          </div>
        ) : (
          <form onSubmit={handleSave} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
            {error && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                {error}
              </div>
            )}

            {/* Delivery Charge Rules */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                Authoritative Delivery Charges
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ip-text-secondary)] mb-1">
                    Standard Flat Rate (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={flatRate}
                    onChange={(e) => setFlatRate(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ip-text-secondary)] mb-1">
                    Default Package Weight (g)
                  </label>
                  <input
                    type="number"
                    value={defaultWeightGrams}
                    onChange={(e) => setDefaultWeightGrams(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                    required
                  />
                </div>
              </div>

              {/* Free Shipping Toggle */}
              <div className="pt-2 border-t border-[var(--ip-divider)]">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableFreeShipping}
                    onChange={(e) => setEnableFreeShipping(e.target.checked)}
                    className="rounded text-[#833AB4] focus:ring-[#833AB4]/20"
                  />
                  <span className="text-sm font-medium text-[var(--ip-text)]">
                    Enable Free Shipping Threshold
                  </span>
                </label>
                {enableFreeShipping && (
                  <div className="mt-2 pl-6">
                    <label className="block text-xs text-[var(--ip-text-secondary)] mb-1">
                      Orders Above (₹) get free shipping:
                    </label>
                    <input
                      type="number"
                      value={freeShippingThreshold}
                      onChange={(e) => setFreeShippingThreshold(e.target.value)}
                      className="w-48 px-3 py-1.5 border border-[var(--ip-border)] rounded-lg text-sm"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Shiprocket Integration */}
            <div className="pt-4 border-t border-[var(--ip-border)] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                  Shiprocket API Integration
                </h4>
                <label className="flex items-center space-x-2 text-xs text-[var(--ip-text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSandbox}
                    onChange={(e) => setIsSandbox(e.target.checked)}
                    className="rounded text-[#833AB4]"
                  />
                  <span>Sandbox / Simulation Mode</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ip-text-secondary)] mb-1">
                    Shiprocket Email
                  </label>
                  <input
                    type="email"
                    placeholder="account@seller.com"
                    value={shiprocketEmail}
                    onChange={(e) => setShiprocketEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ip-text-secondary)] mb-1">
                    Shiprocket Password {hasShiprocketPassword && "(Saved)"}
                  </label>
                  <input
                    type="password"
                    placeholder={hasShiprocketPassword ? "•••••••• (unchanged)" : "Enter password"}
                    value={shiprocketPassword}
                    onChange={(e) => setShiprocketPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Default Warehouse / Pickup Address */}
            <div className="pt-4 border-t border-[var(--ip-border)] space-y-3">
              <h4 className="text-xs font-bold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                Default Warehouse / Pickup Address
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ip-text-secondary)] mb-1">
                    Company / Brand Name
                  </label>
                  <input
                    type="text"
                    placeholder="InstaPilot Store"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ip-text-secondary)] mb-1">
                    Warehouse Contact Phone
                  </label>
                  <input
                    type="text"
                    placeholder="9876543210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ip-text-secondary)] mb-1">
                  Address Line 1
                </label>
                <input
                  type="text"
                  placeholder="Plot 42, Industrial Area"
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ip-text-secondary)] mb-1">City</label>
                  <input
                    type="text"
                    placeholder="Bengaluru"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ip-text-secondary)] mb-1">State</label>
                  <input
                    type="text"
                    placeholder="Karnataka"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ip-text-secondary)] mb-1">Pincode</label>
                  <input
                    type="text"
                    placeholder="560001"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--ip-border)] flex justify-end space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-[#833AB4] text-white rounded-lg text-sm font-semibold hover:bg-[#712F9D] transition"
              >
                {saving ? "Saving..." : "Save Settings"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
