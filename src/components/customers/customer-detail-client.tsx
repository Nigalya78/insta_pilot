"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { type WorkspaceOption } from "@/components/tenant/workspace-switcher";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { CustomerWithMetrics } from "@/lib/customer/types";

interface CustomerAddressRecord {
  id: string;
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string;
  country: string;
  pincode: string;
  addressType: string | null;
  isDefault: boolean;
  createdAt: string;
}

interface OrderRecord {
  id: string;
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  totalAmount: string | number;
  createdAt: string;
  items: Array<{
    id: string;
    productNameSnapshot: string;
    variantNameSnapshot: string | null;
    quantity: number;
    unitPrice: string | number;
    lineTotal: string | number;
  }>;
}

interface CustomerDetailClientProps {
  workspaces: WorkspaceOption[];
  currentSlug: string;
  customerId: string;
  initialCustomer: CustomerWithMetrics;
  user: {
    name?: string | null;
    email?: string | null;
  };
}

export function CustomerDetailClient({
  workspaces,
  currentSlug,
  customerId,
  initialCustomer,
  user,
}: CustomerDetailClientProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [customer, setCustomer] = useState<CustomerWithMetrics>(initialCustomer);
  const [addresses, setAddresses] = useState<CustomerAddressRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [refreshAddressesKey, setRefreshAddressesKey] = useState(0);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Address Modal State
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addrFullName, setAddrFullName] = useState("");
  const [addrPhone, setAddrPhone] = useState("");
  const [addrLine1, setAddrLine1] = useState("");
  const [addrLine2, setAddrLine2] = useState("");
  const [addrCity, setAddrCity] = useState("");
  const [addrState, setAddrState] = useState("");
  const [addrCountry, setAddrCountry] = useState("IN");
  const [addrPincode, setAddrPincode] = useState("");
  const [addrType, setAddrType] = useState("SHIPPING");
  const [addrIsDefault, setAddrIsDefault] = useState(false);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);

  // Edit Customer Modal State
  const [editCustomerOpen, setEditCustomerOpen] = useState(false);
  const [confirmDeleteAddressId, setConfirmDeleteAddressId] = useState<string | null>(null);
  const [deletingAddress, setDeletingAddress] = useState(false);
  const [editName, setEditName] = useState(initialCustomer.name);
  const [editPhone, setEditPhone] = useState(initialCustomer.phone || "");
  const [editEmail, setEditEmail] = useState(initialCustomer.email || "");
  const [customerSaving, setCustomerSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const currentWorkspace = workspaces.find((w) => w.slug === currentSlug) || workspaces[0];

  useEffect(() => {
    let ignore = false;

    async function loadAddresses() {
      if (!currentSlug || !customerId) return;
      try {
        const res = await fetch(`/api/workspaces/${encodeURIComponent(currentSlug)}/customers/${encodeURIComponent(customerId)}/addresses`);
        if (res.ok) {
          const data = await res.json();
          if (!ignore) {
            setAddresses(data.addresses || []);
          }
        }
      } catch (err) {
        console.error("Error loading addresses:", err);
      }
    }

    loadAddresses();
    return () => {
      ignore = true;
    };
  }, [currentSlug, customerId, refreshAddressesKey]);

  useEffect(() => {
    let ignore = false;

    async function loadOrders() {
      if (!currentSlug || !customerId) return;
      setLoadingOrders(true);
      try {
        const res = await fetch(`/api/workspaces/${encodeURIComponent(currentSlug)}/customers/${encodeURIComponent(customerId)}/orders`);
        if (res.ok) {
          const data = await res.json();
          if (!ignore) {
            setOrders(data.orders || []);
          }
        }
      } catch (err) {
        console.error("Error loading orders:", err);
      } finally {
        if (!ignore) {
          setLoadingOrders(false);
        }
      }
    }

    loadOrders();
    return () => {
      ignore = true;
    };
  }, [currentSlug, customerId]);

  const reloadCustomerProfile = async () => {
    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(currentSlug)}/customers/${encodeURIComponent(customerId)}`);
      if (res.ok) {
        const data = await res.json();
        setCustomer(data);
      }
    } catch (err) {
      console.error("Error reloading customer profile:", err);
    }
  };

  const handleUpdateCustomer = async () => {
    setCustomerSaving(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(currentSlug)}/customers/${encodeURIComponent(customerId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          phone: editPhone.trim() || null,
          email: editEmail.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update customer");
      }

      setEditCustomerOpen(false);
      setActionMessage({ type: "success", text: "Customer profile updated successfully." });
      reloadCustomerProfile();
    } catch (err: unknown) {
      setEditError(err instanceof Error ? err.message : "Failed to update customer");
    } finally {
      setCustomerSaving(false);
    }
  };

  const openAddAddressModal = () => {
    setEditingAddressId(null);
    setAddrFullName(customer.name);
    setAddrPhone(customer.phone || "");
    setAddrLine1("");
    setAddrLine2("");
    setAddrCity("");
    setAddrState("");
    setAddrCountry("IN");
    setAddrPincode("");
    setAddrType("SHIPPING");
    setAddrIsDefault(addresses.length === 0);
    setAddressError(null);
    setAddressModalOpen(true);
  };

  const openEditAddressModal = (addr: CustomerAddressRecord) => {
    setEditingAddressId(addr.id);
    setAddrFullName(addr.fullName);
    setAddrPhone(addr.phone);
    setAddrLine1(addr.addressLine1);
    setAddrLine2(addr.addressLine2 || "");
    setAddrCity(addr.city);
    setAddrState(addr.state);
    setAddrCountry(addr.country);
    setAddrPincode(addr.pincode);
    setAddrType(addr.addressType || "SHIPPING");
    setAddrIsDefault(addr.isDefault);
    setAddressError(null);
    setAddressModalOpen(true);
  };

  const handleSaveAddress = async () => {
    setAddressSaving(true);
    setAddressError(null);

    const payload = {
      fullName: addrFullName.trim(),
      phone: addrPhone.trim(),
      addressLine1: addrLine1.trim(),
      addressLine2: addrLine2.trim() || null,
      city: addrCity.trim(),
      state: addrState.trim(),
      country: addrCountry.trim() || "IN",
      pincode: addrPincode.trim(),
      addressType: addrType,
      isDefault: addrIsDefault,
    };

    try {
      let res;
      if (editingAddressId) {
        res = await fetch(
          `/api/workspaces/${encodeURIComponent(currentSlug)}/customers/${encodeURIComponent(customerId)}/addresses/${encodeURIComponent(editingAddressId)}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );
      } else {
        res = await fetch(
          `/api/workspaces/${encodeURIComponent(currentSlug)}/customers/${encodeURIComponent(customerId)}/addresses`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save address");
      }

      setAddressModalOpen(false);
      setActionMessage({
        type: "success",
        text: editingAddressId ? "Address updated successfully." : "Address added successfully.",
      });
      setRefreshAddressesKey((k) => k + 1);
      reloadCustomerProfile();
    } catch (err: unknown) {
      setAddressError(err instanceof Error ? err.message : "Failed to save address");
    } finally {
      setAddressSaving(false);
    }
  };

  const handleSetDefaultAddress = async (addressId: string) => {
    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(currentSlug)}/customers/${encodeURIComponent(customerId)}/addresses/${encodeURIComponent(addressId)}/default`,
        { method: "POST" }
      );
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to set default address");
      }
      setActionMessage({ type: "success", text: "Default address updated." });
      setRefreshAddressesKey((k) => k + 1);
      reloadCustomerProfile();
    } catch (err: unknown) {
      setActionMessage({ type: "error", text: err instanceof Error ? err.message : "Error setting default address" });
    }
  };

  const handleDeleteAddress = (addressId: string) => {
    setConfirmDeleteAddressId(addressId);
  };

  const confirmDeleteAddress = async () => {
    if (!confirmDeleteAddressId) return;
    setDeletingAddress(true);
    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(currentSlug)}/customers/${encodeURIComponent(customerId)}/addresses/${encodeURIComponent(confirmDeleteAddressId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to delete address");
      }
      setActionMessage({ type: "success", text: "Address deleted successfully." });
      setRefreshAddressesKey((k) => k + 1);
      reloadCustomerProfile();
      setConfirmDeleteAddressId(null);
    } catch (err: unknown) {
      setActionMessage({ type: "error", text: err instanceof Error ? err.message : "Error deleting address" });
    } finally {
      setDeletingAddress(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--ip-bg-secondary)] flex flex-col">
      <DashboardHeader
        workspaces={workspaces}
        currentSlug={currentSlug}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        user={user}
      />

      <div className="flex-1 flex overflow-hidden">
        <DashboardSidebar
          currentWorkspace={currentWorkspace}
          user={user}
          mobileOpen={mobileMenuOpen}
          onMobileClose={() => setMobileMenuOpen(false)}
        />

        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Breadcrumb Navigation */}
          <div className="mb-6 flex items-center text-sm text-[var(--ip-text-secondary)]">
            <Link
              href={`/dashboard/customers?workspace=${encodeURIComponent(currentSlug)}`}
              className="hover:text-[#833AB4] transition flex items-center"
            >
              <svg className="w-4 h-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Customers
            </Link>
            <span className="mx-2">/</span>
            <span className="text-[var(--ip-text)] font-medium truncate max-w-xs">{customer.name}</span>
          </div>

          {/* Feedback Alert */}
          {actionMessage && (
            <div
              className={`mb-6 p-4 rounded-xl text-sm flex items-center justify-between ${
                actionMessage.type === "success"
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-red-50 text-red-800 border border-red-200"
              }`}
            >
              <span>{actionMessage.text}</span>
              <button
                onClick={() => setActionMessage(null)}
                className="text-xs font-semibold underline ml-4 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Customer Profile Header */}
          <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs p-6 mb-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center space-x-4">
                <div className="w-14 h-14 rounded-full bg-blue-100 text-[#833AB4] font-bold text-xl flex items-center justify-center">
                  {customer.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-[var(--ip-text)]">{customer.name}</h1>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--ip-text-secondary)] mt-1">
                    {customer.phone && (
                      <span className="flex items-center">
                        <svg className="w-4 h-4 mr-1 text-[var(--ip-text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                        </svg>
                        {customer.phone}
                      </span>
                    )}
                    {customer.email && (
                      <span className="flex items-center">
                        <svg className="w-4 h-4 mr-1 text-[var(--ip-text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                        </svg>
                        {customer.email}
                      </span>
                    )}
                    <span>
                      Customer since {new Date(customer.createdAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    setEditName(customer.name);
                    setEditPhone(customer.phone || "");
                    setEditEmail(customer.email || "");
                    setEditError(null);
                    setEditCustomerOpen(true);
                  }}
                  className="px-3.5 py-2 border border-[var(--ip-border)] rounded-lg text-sm font-medium text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] transition"
                >
                  Edit Profile
                </button>
              </div>
            </div>

            {/* Metrics Ribbon */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-6 border-t border-[var(--ip-divider)]">
              <div>
                <span className="text-xs text-[var(--ip-text-secondary)] font-medium">Total Orders</span>
                <p className="text-xl font-bold text-[var(--ip-text)] mt-1">{customer.metrics.totalOrders}</p>
              </div>
              <div>
                <span className="text-xs text-[var(--ip-text-secondary)] font-medium">Total Purchase Value</span>
                <p className="text-xl font-bold text-emerald-600 mt-1">
                  ₹{Number(customer.metrics.totalSpent).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </p>
              </div>
              <div>
                <span className="text-xs text-[var(--ip-text-secondary)] font-medium">Average Order Value</span>
                <p className="text-xl font-bold text-[var(--ip-text)] mt-1">
                  ₹{Number(customer.metrics.averageOrderValue).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </p>
              </div>
              <div>
                <span className="text-xs text-[var(--ip-text-secondary)] font-medium">Last Order Date</span>
                <p className="text-sm font-semibold text-[var(--ip-text)] mt-2">
                  {customer.metrics.lastOrderDate ? (
                    new Date(customer.metrics.lastOrderDate).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })
                  ) : (
                    <span className="text-[var(--ip-text-muted)] italic font-normal">None yet</span>
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Saved Addresses Section */}
          <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs p-6 mb-8">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-[var(--ip-text)]">Saved Delivery Addresses</h2>
                <p className="text-xs text-[var(--ip-text-secondary)] mt-0.5">
                  Addresses for checkout fulfillment. Editing saved addresses will never alter past order records.
                </p>
              </div>
              <button
                onClick={openAddAddressModal}
                className="inline-flex items-center px-3 py-1.5 border border-transparent rounded-lg shadow-xs text-xs font-medium text-white bg-[#833AB4] hover:bg-[#712F9D] transition"
              >
                <svg className="w-3.5 h-3.5 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add Address
              </button>
            </div>

            {addresses.length === 0 ? (
              <div className="py-8 text-center bg-[var(--ip-bg-secondary)] rounded-lg border border-dashed border-[var(--ip-border)]">
                <p className="text-xs text-[var(--ip-text-secondary)]">No saved addresses on file for this customer.</p>
                <button
                  onClick={openAddAddressModal}
                  className="mt-2 text-xs font-medium text-[#833AB4] hover:underline"
                >
                  Add a delivery address
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className={`relative p-4 rounded-xl border ${
                      addr.isDefault ? "border-[#833AB4] bg-[var(--ip-lavender)]/20" : "border-[var(--ip-border)] bg-[var(--ip-surface)]"
                    } shadow-xs flex flex-col justify-between`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--ip-text-secondary)]">
                          {addr.fullName}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {addr.isDefault && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-800">
                              Default
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]">
                            {addr.addressType || "Shipping"}
                          </span>
                        </div>
                      </div>

                      <div className="text-xs text-[var(--ip-text-secondary)] space-y-1">
                        <p>{addr.addressLine1}</p>
                        {addr.addressLine2 && <p>{addr.addressLine2}</p>}
                        <p>
                          {addr.city}, {addr.state} - {addr.pincode}
                        </p>
                        <p className="text-[var(--ip-text-secondary)] font-mono text-[11px] mt-1">Phone: {addr.phone}</p>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[var(--ip-divider)] flex items-center justify-between text-xs">
                      {!addr.isDefault ? (
                        <button
                          onClick={() => handleSetDefaultAddress(addr.id)}
                          className="text-[#833AB4] hover:text-blue-800 font-medium"
                        >
                          Set Default
                        </button>
                      ) : (
                        <span className="text-[var(--ip-text-muted)] text-[11px]">Primary Address</span>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEditAddressModal(addr)}
                          className="text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDeleteAddress(addr.id)}
                          className="text-red-600 hover:text-red-800"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Customer Order History Section */}
          <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--ip-border)]">
              <h2 className="text-lg font-bold text-[var(--ip-text)]">Order History</h2>
              <p className="text-xs text-[var(--ip-text-secondary)] mt-0.5">
                Past orders placed by this customer in this workspace.
              </p>
            </div>

            {loadingOrders ? (
              <div className="py-12 text-center text-xs text-[var(--ip-text-secondary)]">Loading order history...</div>
            ) : orders.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--ip-text-secondary)]">
                No orders have been recorded for this customer yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[var(--ip-divider)]">
                  <thead className="bg-[var(--ip-bg-secondary)]">
                    <tr>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                        Order Number
                      </th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                        Date
                      </th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                        Order Status
                      </th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                        Payment
                      </th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                        Items
                      </th>
                      <th scope="col" className="px-6 py-3 text-right text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                        Total Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-[var(--ip-surface)] divide-y divide-[var(--ip-divider)]">
                    {orders.map((o) => (
                      <tr key={o.id} className="hover:bg-[var(--ip-bg-secondary)]/80 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-[#833AB4]">
                          {o.orderNumber}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-[var(--ip-text-secondary)]">
                          {new Date(o.createdAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-medium ${
                              o.orderStatus === "DELIVERED"
                                ? "bg-emerald-100 text-emerald-800"
                                : o.orderStatus === "APPROVED" || o.orderStatus === "PROCESSING"
                                ? "bg-blue-100 text-blue-800"
                                : o.orderStatus === "CANCELLED" || o.orderStatus === "REJECTED"
                                ? "bg-red-100 text-red-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {o.orderStatus}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded font-medium ${
                              o.paymentStatus === "PAID"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]"
                            }`}
                          >
                            {o.paymentStatus}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-xs text-[var(--ip-text-secondary)]">
                          {o.items?.length || 0} item{o.items?.length !== 1 ? "s" : ""}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-bold text-[var(--ip-text)]">
                          ₹{Number(o.totalAmount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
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

      {/* Edit Customer Profile Modal */}
      {editCustomerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-[var(--ip-surface)] rounded-xl shadow-xl max-w-md w-full p-6 border border-[var(--ip-border)]">
            <h2 className="text-lg font-bold text-[var(--ip-text)] mb-2">Edit Customer Profile</h2>
            {editError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-600">
                {editError}
              </div>
            )}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">Phone Number</label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">Email Address</label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                />
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditCustomerOpen(false)}
                className="px-4 py-2 border border-[var(--ip-border)] rounded-lg text-sm font-medium text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={customerSaving || !editName.trim()}
                onClick={handleUpdateCustomer}
                className="px-4 py-2 border border-transparent rounded-lg text-sm font-medium text-white bg-[#833AB4] hover:bg-[#712F9D] disabled:opacity-50"
              >
                {customerSaving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Address Modal */}
      {addressModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-[var(--ip-surface)] rounded-xl shadow-xl max-w-lg w-full p-6 border border-[var(--ip-border)] max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-[var(--ip-text)] mb-2">
              {editingAddressId ? "Edit Delivery Address" : "Add Delivery Address"}
            </h2>

            {addressError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-600">
                {addressError}
              </div>
            )}

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                    Recipient Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={addrFullName}
                    onChange={(e) => setAddrFullName(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                    Contact Phone <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={addrPhone}
                    onChange={(e) => setAddrPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                  Address Line 1 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Flat, House no., Building, Street"
                  value={addrLine1}
                  onChange={(e) => setAddrLine1(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                  Address Line 2 (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Apartment, suite, landmark"
                  value={addrLine2}
                  onChange={(e) => setAddrLine2(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                    City <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={addrCity}
                    onChange={(e) => setAddrCity(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                    State <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={addrState}
                    onChange={(e) => setAddrState(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                    Pincode <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={addrPincode}
                    onChange={(e) => setAddrPincode(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">Address Label</label>
                  <select
                    value={addrType}
                    onChange={(e) => setAddrType(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm bg-[var(--ip-surface)]"
                  >
                    <option value="SHIPPING">Shipping</option>
                    <option value="HOME">Home</option>
                    <option value="WORK">Work</option>
                    <option value="BILLING">Billing</option>
                  </select>
                </div>
                <div className="flex items-center pt-5">
                  <label className="inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addrIsDefault}
                      onChange={(e) => setAddrIsDefault(e.target.checked)}
                      className="rounded text-[#833AB4] focus:ring-[#833AB4]/20 h-4 w-4"
                    />
                    <span className="ml-2 text-xs font-medium text-[var(--ip-text-secondary)]">Set as default address</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setAddressModalOpen(false)}
                className="px-4 py-2 border border-[var(--ip-border)] rounded-lg text-sm font-medium text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={addressSaving || !addrFullName.trim() || !addrPhone.trim() || !addrLine1.trim() || !addrCity.trim() || !addrState.trim() || !addrPincode.trim()}
                onClick={handleSaveAddress}
                className="px-4 py-2 border border-transparent rounded-lg text-sm font-medium text-white bg-[#833AB4] hover:bg-[#712F9D] disabled:opacity-50"
              >
                {addressSaving ? "Saving..." : "Save Address"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmDeleteAddressId)}
        title="Delete Saved Address"
        description="Are you sure you want to delete this saved shipping address? This action cannot be undone."
        confirmLabel="Delete Address"
        loading={deletingAddress}
        onConfirm={confirmDeleteAddress}
        onClose={() => setConfirmDeleteAddressId(null)}
      />
    </div>
  );
}
