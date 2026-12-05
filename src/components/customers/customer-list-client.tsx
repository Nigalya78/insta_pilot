"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { type WorkspaceOption } from "@/components/tenant/workspace-switcher";
import type { CustomerWithMetrics } from "@/lib/customer/types";

interface CustomerListClientProps {
  workspaces: WorkspaceOption[];
  currentSlug: string;
  user: {
    name?: string | null;
    email?: string | null;
  };
}

export function CustomerListClient({
  workspaces,
  currentSlug,
  user,
}: CustomerListClientProps) {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [customers, setCustomers] = useState<CustomerWithMetrics[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Pagination
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [summary, setSummary] = useState({
    totalCustomers: 0,
    activeCustomersWithOrders: 0,
    totalRevenue: "0.00",
  });

  // Create Customer Modal State
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [ambiguityWarning, setAmbiguityWarning] = useState<string | null>(null);

  const currentWorkspace = workspaces.find((w) => w.slug === currentSlug) || workspaces[0];

  useEffect(() => {
    let ignore = false;

    async function loadCustomers() {
      if (!currentSlug) return;
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          page: page.toString(),
          limit: "15",
        });
        if (searchTerm.trim()) {
          params.append("search", searchTerm.trim());
        }

        const res = await fetch(`/api/workspaces/${encodeURIComponent(currentSlug)}/customers?${params.toString()}`);
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Failed to load customers");
        }

        const data = await res.json();
        if (!ignore) {
          setCustomers(data.customers || []);
          setTotalPages(data.pagination?.totalPages || 1);
          if (data.summary) {
            setSummary(data.summary);
          }
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Failed to load customers");
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadCustomers();
    return () => {
      ignore = true;
    };
  }, [currentSlug, page, searchTerm, refreshKey]);

  const handleCreateCustomer = async (force: boolean = false) => {
    if (!currentSlug) return;
    setCreating(true);
    setFormError(null);
    setAmbiguityWarning(null);

    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(currentSlug)}/customers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          phone: newPhone.trim() || null,
          email: newEmail.trim() || null,
          forceCreate: force,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.code === "CUSTOMER_IDENTITY_AMBIGUOUS") {
          setAmbiguityWarning(data.error);
          return;
        }
        if (data.code === "CUSTOMER_DUPLICATE") {
          setFormError(`${data.error}. Check existing customer ID: ${data.existingCustomerId}`);
          return;
        }
        throw new Error(data.error || "Failed to create customer");
      }

      // Success
      setCreateModalOpen(false);
      setNewName("");
      setNewPhone("");
      setNewEmail("");
      setRefreshKey((k) => k + 1);
      if (data.customer?.id) {
        router.push(`/dashboard/customers/${data.customer.id}?workspace=${encodeURIComponent(currentSlug)}`);
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setCreating(false);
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
          {/* Header & Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
            <div>
              <h1 className="text-2xl font-bold text-[var(--ip-text)] tracking-tight">Customer Management</h1>
              <p className="text-sm text-[var(--ip-text-secondary)] mt-1">
                View customer profiles, contact info, order history and saved delivery addresses.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  setNewName("");
                  setNewPhone("");
                  setNewEmail("");
                  setFormError(null);
                  setAmbiguityWarning(null);
                  setCreateModalOpen(true);
                }}
                className="inline-flex items-center justify-center px-4 py-2 border border-transparent rounded-lg shadow-xs text-sm font-medium text-white bg-[#833AB4] hover:bg-[#712F9D] transition"
              >
                <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add Customer
              </button>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-8">
            <div className="bg-[var(--ip-surface)] p-5 rounded-xl border border-[var(--ip-border)] shadow-xs">
              <div className="text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">Total Customers</div>
              <div className="text-2xl font-bold text-[var(--ip-text)] mt-2">{summary.totalCustomers}</div>
              <div className="text-xs text-[var(--ip-text-secondary)] mt-1">Registered in workspace</div>
            </div>
            <div className="bg-[var(--ip-surface)] p-5 rounded-xl border border-[var(--ip-border)] shadow-xs">
              <div className="text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">Active Customers</div>
              <div className="text-2xl font-bold text-[#833AB4] mt-2">{summary.activeCustomersWithOrders}</div>
              <div className="text-xs text-[var(--ip-text-secondary)] mt-1">With 1 or more placed orders</div>
            </div>
            <div className="bg-[var(--ip-surface)] p-5 rounded-xl border border-[var(--ip-border)] shadow-xs">
              <div className="text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">Total Customer Revenue</div>
              <div className="text-2xl font-bold text-emerald-600 mt-2">₹{summary.totalRevenue}</div>
              <div className="text-xs text-[var(--ip-text-secondary)] mt-1">Non-cancelled order volume</div>
            </div>
          </div>

          {/* Search Bar */}
          <div className="bg-[var(--ip-surface)] p-4 rounded-xl border border-[var(--ip-border)] shadow-xs mb-6">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--ip-text-muted)]">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <input
                type="text"
                placeholder="Search customers by name, phone or email..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-10 pr-4 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-[#833AB4]/20 focus:border-[#833AB4]"
              />
            </div>
          </div>

          {/* Customer Table */}
          <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs overflow-hidden">
            {loading ? (
              <div className="py-20 flex flex-col items-center justify-center text-[var(--ip-text-secondary)] text-sm">
                <svg className="animate-spin h-6 w-6 text-[#833AB4] mb-3" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                <span>Loading customers...</span>
              </div>
            ) : error ? (
              <div className="p-8 text-center">
                <div className="text-sm font-medium text-red-600">{error}</div>
                <button
                  onClick={() => setRefreshKey((k) => k + 1)}
                  className="mt-3 inline-flex items-center px-3 py-1.5 border border-[var(--ip-border)] rounded-md text-xs text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)]"
                >
                  Retry
                </button>
              </div>
            ) : customers.length === 0 ? (
              <div className="py-16 px-4 text-center">
                <div className="mx-auto w-12 h-12 rounded-full bg-[var(--ip-bg-secondary)] flex items-center justify-center text-[var(--ip-text-muted)] mb-3">
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                </div>
                <h3 className="text-sm font-semibold text-[var(--ip-text)]">No customers found</h3>
                <p className="text-xs text-[var(--ip-text-secondary)] mt-1 max-w-sm mx-auto">
                  {searchTerm ? "No customers match your search criteria." : "Get started by adding your first customer or creating an order."}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[var(--ip-divider)]">
                  <thead className="bg-[var(--ip-bg-secondary)]">
                    <tr>
                      <th scope="col" className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                        Customer
                      </th>
                      <th scope="col" className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                        Contact Info
                      </th>
                      <th scope="col" className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                        Orders
                      </th>
                      <th scope="col" className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                        Lifetime Spend
                      </th>
                      <th scope="col" className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                        Last Order
                      </th>
                      <th scope="col" className="px-6 py-3.5 text-right text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-[var(--ip-surface)] divide-y divide-[var(--ip-divider)]">
                    {customers.map((customer) => (
                      <tr key={customer.id} className="hover:bg-[var(--ip-bg-secondary)]/80 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center">
                            <div className="w-8 h-8 rounded-full bg-blue-100 text-[#833AB4] font-semibold flex items-center justify-center text-xs mr-3">
                              {customer.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="text-sm font-medium text-[var(--ip-text)]">{customer.name}</div>
                              {customer.defaultAddress && (
                                <div className="text-xs text-[var(--ip-text-secondary)]">
                                  {customer.defaultAddress.city}, {customer.defaultAddress.state}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-[var(--ip-text-secondary)]">
                          <div>{customer.phone || <span className="text-[var(--ip-text-muted)] italic">No phone</span>}</div>
                          {customer.email && <div className="text-xs text-[var(--ip-text-secondary)]">{customer.email}</div>}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--ip-bg-secondary)] text-[var(--ip-text)]">
                            {customer.metrics.totalOrders} {customer.metrics.totalOrders === 1 ? "order" : "orders"}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-[var(--ip-text)]">
                          ₹{Number(customer.metrics.totalSpent).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-[var(--ip-text-secondary)]">
                          {customer.metrics.lastOrderDate ? (
                            new Date(customer.metrics.lastOrderDate).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })
                          ) : (
                            <span className="text-[var(--ip-text-muted)] italic">Never</span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <Link
                            href={`/dashboard/customers/${customer.id}?workspace=${encodeURIComponent(currentSlug)}`}
                            className="text-[#833AB4] hover:text-blue-900 inline-flex items-center"
                          >
                            View details
                            <svg className="w-4 h-4 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                            </svg>
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="px-6 py-3 border-t border-[var(--ip-border)] flex items-center justify-between text-xs text-[var(--ip-text-secondary)]">
                <div>Page {page} of {totalPages}</div>
                <div className="flex gap-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 border border-[var(--ip-border)] rounded-md disabled:opacity-50 hover:bg-[var(--ip-bg-secondary)]"
                  >
                    Previous
                  </button>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1 border border-[var(--ip-border)] rounded-md disabled:opacity-50 hover:bg-[var(--ip-bg-secondary)]"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Create Customer Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-[var(--ip-surface)] rounded-xl shadow-xl max-w-md w-full p-6 border border-[var(--ip-border)]">
            <h2 className="text-lg font-bold text-[var(--ip-text)] mb-2">Add New Customer</h2>
            <p className="text-xs text-[var(--ip-text-secondary)] mb-4">
              Enter customer details. Phone number is primary; email is optional.
            </p>

            {formError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-600">
                {formError}
              </div>
            )}

            {ambiguityWarning && (
              <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                <p className="font-semibold mb-1">Identity Confirmation Required:</p>
                <p>{ambiguityWarning}</p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleCreateCustomer(true)}
                    className="px-3 py-1 bg-amber-600 text-white rounded text-xs font-medium hover:bg-amber-700"
                  >
                    Confirm & Create Anyway
                  </button>
                  <button
                    type="button"
                    onClick={() => setAmbiguityWarning(null)}
                    className="px-3 py-1 border border-[var(--ip-border)] rounded text-xs text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Priya Sharma"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-[#833AB4]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  placeholder="e.g. +91 98765 43210"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-[#833AB4]/20"
                />
                <p className="text-[11px] text-[var(--ip-text-muted)] mt-1">Recommended for WhatsApp & SMS order notifications.</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                  Email Address (Optional)
                </label>
                <input
                  type="email"
                  placeholder="e.g. priya@example.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-[#833AB4]/20"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="px-4 py-2 border border-[var(--ip-border)] rounded-lg text-sm font-medium text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creating || !newName.trim() || (!newPhone.trim() && !newEmail.trim())}
                onClick={() => handleCreateCustomer(false)}
                className="px-4 py-2 border border-transparent rounded-lg text-sm font-medium text-white bg-[#833AB4] hover:bg-[#712F9D] disabled:opacity-50"
              >
                {creating ? "Saving..." : "Create Customer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
