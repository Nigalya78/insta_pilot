"use client";

import { useState, useEffect, useCallback } from "react";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { type WorkspaceOption } from "@/components/tenant/workspace-switcher";
import { ShipmentStatus } from "@prisma/client";
import { ShipmentDetailModal, type ShipmentDetail } from "./shipment-detail-modal";
import { BookCourierModal } from "./book-courier-modal";
import { CreateShipmentModal } from "./create-shipment-modal";
import { ShippingConfigModal } from "./shipping-config-modal";

interface ShipmentItem {
  id: string;
  shipmentNumber: string;
  status: ShipmentStatus;
  providerType: string;
  providerCourierName?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  shippingCharge: string | number;
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  deliveryAddressSnapshot: Record<string, string | null | undefined>;
  createdAt: string;
  order?: {
    id: string;
    orderNumber: string;
    orderStatus: string;
    customer?: {
      name: string;
      phone?: string | null;
    } | null;
  } | null;
  items?: Array<{
    id: string;
    productNameSnapshot: string;
    quantity: number;
  }>;
}

interface ShipmentListClientProps {
  workspaces: WorkspaceOption[];
  currentSlug: string;
  user: {
    name?: string | null;
    email?: string | null;
  };
}

export function ShipmentListClient({
  workspaces,
  currentSlug,
  user,
}: ShipmentListClientProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shipments, setShipments] = useState<ShipmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [statusTab, setStatusTab] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  // Modals state
  const [selectedShipment, setSelectedShipment] = useState<ShipmentDetail | null>(null);
  const [bookingShipment, setBookingShipment] = useState<ShipmentItem | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const fetchShipments = useCallback(() => {
    setRefreshTrigger((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let ignore = false;

    async function loadShipments() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (statusTab !== "ALL") {
          params.append("status", statusTab);
        }
        if (search.trim()) {
          params.append("search", search.trim());
        }

        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(currentSlug)}/shipments?${params.toString()}`
        );
        if (!res.ok) {
          throw new Error("Failed to load shipments");
        }
        const data = await res.json();
        if (!ignore) {
          setShipments(data.shipments || []);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Failed to load shipments");
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadShipments();

    return () => {
      ignore = true;
    };
  }, [currentSlug, statusTab, search, refreshTrigger]);

  // Derived KPI Counts
  const pendingBookingCount = shipments.filter(
    (s) => s.status === "PENDING_BOOKING" || s.status === "DRAFT"
  ).length;
  const inTransitCount = shipments.filter((s) =>
    ["DISPATCHED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "BOOKED", "MANIFESTED"].includes(
      s.status
    )
  ).length;
  const deliveredCount = shipments.filter((s) => s.status === "DELIVERED").length;
  const exceptionCount = shipments.filter((s) =>
    ["EXCEPTION", "BOOKING_FAILED", "RTO_INITIATED", "RTO_DELIVERED"].includes(s.status)
  ).length;

  const currentWorkspace = workspaces.find((w) => w.slug === currentSlug) || {
    name: "Workspace",
    slug: currentSlug,
  };

  return (
    <div className="flex h-screen bg-[var(--ip-bg-secondary)] font-sans">
      <DashboardSidebar
        currentWorkspace={currentWorkspace}
        user={user}
        mobileOpen={mobileMenuOpen}
        onMobileClose={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <DashboardHeader
          workspaces={workspaces}
          currentSlug={currentSlug}
          user={user}
          onOpenMobileMenu={() => setMobileMenuOpen(!mobileMenuOpen)}
        />

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          {/* Page Title & Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-6 border-b border-[var(--ip-border)] gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[var(--ip-text)] tracking-tight">
                Logistics & Shipments
              </h1>
              <p className="text-sm text-[var(--ip-text-secondary)] mt-1">
                Manage delivery charges, courier booking, tracking numbers, and fulfillment.
              </p>
            </div>
            <div className="flex items-center space-x-3">
              <button
                onClick={() => setConfigModalOpen(true)}
                className="px-3.5 py-2 text-sm font-semibold text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg shadow-2xs hover:bg-[var(--ip-bg-secondary)] transition flex items-center space-x-2"
              >
                
                <span>Shipping Rules</span>
              </button>
              <button
                onClick={() => setCreateModalOpen(true)}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#833AB4] rounded-lg shadow-2xs hover:bg-[#712F9D] transition flex items-center space-x-2"
              >
                
                <span>Create Shipment</span>
              </button>
            </div>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 my-6">
            <div className="bg-[var(--ip-surface)] p-4 rounded-xl border border-[var(--ip-border)] shadow-2xs">
              <span className="text-xs font-semibold uppercase text-[var(--ip-text-secondary)] tracking-wider">
                Ready to Book
              </span>
              <div className="text-2xl font-bold text-amber-600 mt-1">
                {pendingBookingCount}
              </div>
              <p className="text-xs text-[var(--ip-text-muted)] mt-1">Awaiting carrier dispatch</p>
            </div>

            <div className="bg-[var(--ip-surface)] p-4 rounded-xl border border-[var(--ip-border)] shadow-2xs">
              <span className="text-xs font-semibold uppercase text-[var(--ip-text-secondary)] tracking-wider">
                In Transit
              </span>
              <div className="text-2xl font-bold text-[#833AB4] mt-1">
                {inTransitCount}
              </div>
              <p className="text-xs text-[var(--ip-text-muted)] mt-1">Out with couriers</p>
            </div>

            <div className="bg-[var(--ip-surface)] p-4 rounded-xl border border-[var(--ip-border)] shadow-2xs">
              <span className="text-xs font-semibold uppercase text-[var(--ip-text-secondary)] tracking-wider">
                Delivered
              </span>
              <div className="text-2xl font-bold text-green-600 mt-1">
                {deliveredCount}
              </div>
              <p className="text-xs text-[var(--ip-text-muted)] mt-1">Successfully fulfilled</p>
            </div>

            <div className="bg-[var(--ip-surface)] p-4 rounded-xl border border-[var(--ip-border)] shadow-2xs">
              <span className="text-xs font-semibold uppercase text-[var(--ip-text-secondary)] tracking-wider">
                Exceptions & Failed
              </span>
              <div className="text-2xl font-bold text-red-600 mt-1">
                {exceptionCount}
              </div>
              <p className="text-xs text-[var(--ip-text-muted)] mt-1">Requires seller attention</p>
            </div>
          </div>

          {/* Filters & Search */}
          <div className="bg-[var(--ip-surface)] p-4 rounded-xl border border-[var(--ip-border)] shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              {/* Status Tabs */}
              <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
                {[
                  { label: "All Shipments", value: "ALL" },
                  { label: "Pending Booking", value: "PENDING_BOOKING" },
                  { label: "Booked", value: "BOOKED" },
                  { label: "In Transit", value: "IN_TRANSIT" },
                  { label: "Delivered", value: "DELIVERED" },
                  { label: "Exceptions", value: "EXCEPTION" },
                ].map((tab) => (
                  <button
                    key={tab.value}
                    onClick={() => setStatusTab(tab.value)}
                    className={`px-3 py-1.5 rounded-lg transition ${
                      statusTab === tab.value
                        ? "bg-[#833AB4] text-white"
                        : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] hover:bg-[var(--ip-border)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Search Box */}
              <div className="w-full sm:w-64">
                <input
                  type="text"
                  placeholder="Search AWB, shipment #..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-[var(--ip-border)] rounded-lg focus:outline-hidden focus:ring-2 focus:ring-[#833AB4]/20"
                />
              </div>
            </div>

            {/* Shipments Table */}
            {loading ? (
              <div className="py-12 text-center text-[var(--ip-text-muted)] text-sm">
                Loading shipments...
              </div>
            ) : error ? (
              <div className="p-4 bg-red-50 text-red-700 text-sm rounded-lg border border-red-200">
                {error}
              </div>
            ) : shipments.length === 0 ? (
              <div className="py-12 text-center">
                <div className="w-12 h-12 rounded-full bg-[var(--ip-bg-secondary)] text-[var(--ip-text-muted)] flex items-center justify-center mx-auto text-xl mb-3">
                  
                </div>
                <h4 className="text-sm font-semibold text-[var(--ip-text)]">No shipments found</h4>
                <p className="text-xs text-[var(--ip-text-secondary)] mt-1 max-w-sm mx-auto">
                  {statusTab === "ALL"
                    ? "Click 'Create Shipment' to prepare your first order for courier dispatch."
                    : "No shipments match the selected filter."}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--ip-border)] text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider bg-[var(--ip-bg-secondary)]/50">
                      <th className="py-3 px-4">Shipment #</th>
                      <th className="py-3 px-4">Order #</th>
                      <th className="py-3 px-4">Carrier & Tracking</th>
                      <th className="py-3 px-4">Recipient</th>
                      <th className="py-3 px-4">Package</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ip-divider)] text-[var(--ip-text-secondary)]">
                    {shipments.map((s) => (
                      <tr key={s.id} className="hover:bg-[var(--ip-bg-secondary)]/70 transition">
                        <td className="py-3 px-4 font-bold text-[var(--ip-text)]">
                          {s.shipmentNumber}
                        </td>
                        <td className="py-3 px-4 text-[#833AB4] font-medium">
                          {s.order?.orderNumber || "—"}
                        </td>
                        <td className="py-3 px-4">
                          <div>
                            <span className="font-semibold text-[var(--ip-text)] block text-xs">
                              {s.providerCourierName || s.providerType}
                            </span>
                            {s.trackingNumber ? (
                              <span className="font-mono text-xs text-[var(--ip-text-secondary)]">
                                AWB: {s.trackingNumber}
                              </span>
                            ) : (
                              <span className="text-xs text-amber-600 italic">
                                Unbooked
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div>
                            <span className="font-medium text-[var(--ip-text)] block">
                              {s.deliveryAddressSnapshot?.fullName || s.order?.customer?.name || "Customer"}
                            </span>
                            <span className="text-xs text-[var(--ip-text-muted)]">
                              {s.deliveryAddressSnapshot?.city}, {s.deliveryAddressSnapshot?.pincode}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[var(--ip-text-secondary)]">
                          <span>{s.weightGrams}g</span>
                          <span className="text-[var(--ip-text-muted)] block">
                            {s.lengthCm}×{s.widthCm}×{s.heightCm} cm
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                              s.status === "DELIVERED"
                                ? "bg-green-100 text-green-800"
                                : s.status === "IN_TRANSIT" || s.status === "DISPATCHED"
                                ? "bg-blue-100 text-blue-800"
                                : s.status === "BOOKED"
                                ? "bg-indigo-100 text-indigo-800"
                                : s.status === "CANCELLED"
                                ? "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {s.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-2">
                          {["PENDING_BOOKING", "BOOKING_FAILED", "DRAFT"].includes(s.status) && (
                            <button
                              onClick={() => setBookingShipment(s)}
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-[#833AB4] rounded hover:bg-[#712F9D] transition"
                            >
                              Book Courier
                            </button>
                          )}
                          <button
                            onClick={() => setSelectedShipment(s as unknown as ShipmentDetail)}
                            className="px-2.5 py-1 text-xs font-semibold text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded hover:bg-[var(--ip-bg-secondary)] transition"
                          >
                            Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Detail Modal */}
      {selectedShipment && (
        <ShipmentDetailModal
          shipment={selectedShipment}
          workspaceSlug={currentSlug}
          onClose={() => setSelectedShipment(null)}
          onRefresh={() => {
            fetchShipments();
            // Refresh detailed shipment
            fetch(
              `/api/workspaces/${encodeURIComponent(currentSlug)}/shipments/${selectedShipment.id}`
            )
              .then((res) => res.json())
              .then((d) => setSelectedShipment(d as ShipmentDetail))
              .catch(() => {});
          }}
        />
      )}

      {/* Courier Booking Modal */}
      {bookingShipment && (
        <BookCourierModal
          shipmentId={bookingShipment.id}
          shipmentNumber={bookingShipment.shipmentNumber}
          orderNumber={bookingShipment.order?.orderNumber || ""}
          recipientPincode={bookingShipment.deliveryAddressSnapshot?.pincode || "560001"}
          weightGrams={bookingShipment.weightGrams}
          workspaceSlug={currentSlug}
          onClose={() => setBookingShipment(null)}
          onSuccess={() => {
            setBookingShipment(null);
            fetchShipments();
          }}
        />
      )}

      {/* Create Shipment Modal */}
      {createModalOpen && (
        <CreateShipmentModal
          workspaceSlug={currentSlug}
          onClose={() => setCreateModalOpen(false)}
          onSuccess={(newShipment) => {
            setCreateModalOpen(false);
            fetchShipments();
            setBookingShipment(newShipment as ShipmentItem);
          }}
        />
      )}

      {/* Shipping Configuration Modal */}
      {configModalOpen && (
        <ShippingConfigModal
          workspaceSlug={currentSlug}
          onClose={() => setConfigModalOpen(false)}
          onSuccess={() => {
            setConfigModalOpen(false);
            fetchShipments();
          }}
        />
      )}
    </div>
  );
}
