"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { type WorkspaceOption } from "@/components/tenant/workspace-switcher";
import { OrderStatus, PaymentStatus, OrderSource } from "@prisma/client";

interface OrderListItem {
  id: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  source: OrderSource;
  totalAmount: string | number;
  currency: string;
  createdAt: string;
  customer?: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
  } | null;
  items?: Array<{
    id: string;
    productNameSnapshot: string;
    variantNameSnapshot: string | null;
    skuSnapshot: string;
    quantity: number;
    unitPrice: string | number;
    lineTotal: string | number;
  }>;
}

interface OrderSummaryData {
  totalOrders: number;
  totalRevenue: string | number;
  pendingApprovalCount: number;
  processingCount: number;
  readyToShipCount: number;
  shippedCount: number;
  deliveredCount: number;
  cancelledCount: number;
  unpaidCount: number;
  paidCount: number;
  byStatus: Record<string, number>;
  byPaymentStatus: Record<string, number>;
  bySource: Record<string, number>;
  recentOrdersCount24h: number;
}

interface OrderListClientProps {
  workspaces: WorkspaceOption[];
  currentSlug: string;
  user: {
    name?: string | null;
    email?: string | null;
  };
}

export function formatOrderCurrency(
  amount: number | string,
  currency: string = "INR"
): string {
  const num = typeof amount === "number" ? amount : Number(amount);
  if (isNaN(num)) return "₹0.00";
  if (currency === "INR") {
    return `₹${num.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `${currency} ${num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function OrderListClient({
  workspaces,
  currentSlug,
  user,
}: OrderListClientProps) {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [orders, setOrders] = useState<OrderListItem[]>([]);
  const [summary, setSummary] = useState<OrderSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filter States
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>("");
  const [sourceFilter, setSourceFilter] = useState<string>("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Pagination
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const limit = 15;

  const currentWorkspace =
    workspaces.find((w) => w.slug === currentSlug) || workspaces[0];

  // Fetch KPI Summary
  useEffect(() => {
    let ignore = false;
    async function loadSummary() {
      if (!currentSlug) return;
      setSummaryLoading(true);
      try {
        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(currentSlug)}/orders/summary`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = await res.json();
          if (!ignore) {
            setSummary(data);
          }
        }
      } catch (err) {
        console.error("Failed to fetch order summary:", err);
      } finally {
        if (!ignore) setSummaryLoading(false);
      }
    }
    loadSummary();
    return () => {
      ignore = true;
    };
  }, [currentSlug]);

  // Fetch Orders Table Data
  useEffect(() => {
    let ignore = false;
    async function loadOrders() {
      if (!currentSlug) return;
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          page: page.toString(),
          limit: limit.toString(),
          sortBy,
          sortOrder,
        });

        if (search.trim()) params.append("search", search.trim());
        if (statusFilter) params.append("status", statusFilter);
        if (paymentStatusFilter) params.append("paymentStatus", paymentStatusFilter);
        if (sourceFilter) params.append("source", sourceFilter);
        if (dateFrom) params.append("dateFrom", dateFrom);
        if (dateTo) params.append("dateTo", dateTo);

        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(currentSlug)}/orders?${params.toString()}`,
          { cache: "no-store" }
        );

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || "Failed to load orders");
        }

        const data = await res.json();
        if (!ignore) {
          setOrders(data.orders || []);
          setTotalCount(data.pagination?.totalCount || 0);
          setTotalPages(data.pagination?.totalPages || 1);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Error loading orders");
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadOrders();
    return () => {
      ignore = true;
    };
  }, [
    currentSlug,
    page,
    search,
    statusFilter,
    paymentStatusFilter,
    sourceFilter,
    dateFrom,
    dateTo,
    sortBy,
    sortOrder,
  ]);

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("");
    setPaymentStatusFilter("");
    setSourceFilter("");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search) ||
    Boolean(statusFilter) ||
    Boolean(paymentStatusFilter) ||
    Boolean(sourceFilter) ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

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
          {/* Header & Page Title */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
            <div>
              <h1 className="text-2xl font-bold text-[var(--ip-text)] tracking-tight">
                Order Management
              </h1>
              <p className="text-sm text-[var(--ip-text-secondary)] mt-1">
                Monitor customer orders, verify payments, approve workflows and coordinate fulfillment.
              </p>
            </div>
            <Link
              href={`/dashboard/orders/new?workspace=${encodeURIComponent(currentSlug)}`}
              className="inline-flex items-center justify-center px-4 py-2.5 bg-[#833AB4] hover:bg-[#712F9D] text-white text-sm font-semibold rounded-lg shadow-sm transition space-x-2 shrink-0 self-start sm:self-auto"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              <span>Create Order</span>
            </Link>
          </div>

          {/* TASK 1: KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 mb-8">
            {/* Total Orders */}
            <div
              onClick={() => {
                setStatusFilter("");
                setPage(1);
              }}
              className={`p-4 rounded-xl border cursor-pointer transition ${
                statusFilter === ""
                  ? "bg-[var(--ip-lavender)]/50 border-blue-400 ring-2 ring-blue-100"
                  : "bg-[var(--ip-surface)] border-[var(--ip-border)] hover:border-[var(--ip-border)]"
              } shadow-xs`}
            >
              <div className="text-[11px] font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                Total Orders
              </div>
              <div className="text-xl font-bold text-[var(--ip-text)] mt-1.5">
                {summaryLoading ? "..." : summary?.totalOrders ?? 0}
              </div>
              <div className="text-[11px] text-[var(--ip-text-muted)] mt-0.5">All time</div>
            </div>

            {/* Pending Approval */}
            <div
              onClick={() => {
                setStatusFilter(
                  statusFilter === OrderStatus.PENDING_APPROVAL
                    ? ""
                    : OrderStatus.PENDING_APPROVAL
                );
                setPage(1);
              }}
              className={`p-4 rounded-xl border cursor-pointer transition ${
                statusFilter === OrderStatus.PENDING_APPROVAL
                  ? "bg-amber-50 border-amber-400 ring-2 ring-amber-100"
                  : "bg-[var(--ip-surface)] border-[var(--ip-border)] hover:border-[var(--ip-border)]"
              } shadow-xs`}
            >
              <div className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider">
                Pending
              </div>
              <div className="text-xl font-bold text-amber-700 mt-1.5">
                {summaryLoading ? "..." : summary?.pendingApprovalCount ?? 0}
              </div>
              <div className="text-[11px] text-[var(--ip-text-muted)] mt-0.5">Needs review</div>
            </div>

            {/* Approved */}
            <div
              onClick={() => {
                setStatusFilter(
                  statusFilter === OrderStatus.APPROVED ? "" : OrderStatus.APPROVED
                );
                setPage(1);
              }}
              className={`p-4 rounded-xl border cursor-pointer transition ${
                statusFilter === OrderStatus.APPROVED
                  ? "bg-[var(--ip-lavender)] border-blue-400 ring-2 ring-blue-100"
                  : "bg-[var(--ip-surface)] border-[var(--ip-border)] hover:border-[var(--ip-border)]"
              } shadow-xs`}
            >
              <div className="text-[11px] font-semibold text-[#833AB4] uppercase tracking-wider">
                Approved
              </div>
              <div className="text-xl font-bold text-[#833AB4] mt-1.5">
                {summaryLoading
                  ? "..."
                  : summary?.byStatus?.APPROVED ?? 0}
              </div>
              <div className="text-[11px] text-[var(--ip-text-muted)] mt-0.5">Stock held</div>
            </div>

            {/* Processing */}
            <div
              onClick={() => {
                setStatusFilter(
                  statusFilter === OrderStatus.PROCESSING
                    ? ""
                    : OrderStatus.PROCESSING
                );
                setPage(1);
              }}
              className={`p-4 rounded-xl border cursor-pointer transition ${
                statusFilter === OrderStatus.PROCESSING
                  ? "bg-[var(--ip-lavender)] border-indigo-400 ring-2 ring-indigo-100"
                  : "bg-[var(--ip-surface)] border-[var(--ip-border)] hover:border-[var(--ip-border)]"
              } shadow-xs`}
            >
              <div className="text-[11px] font-semibold text-[#833AB4] uppercase tracking-wider">
                Processing
              </div>
              <div className="text-xl font-bold text-[#833AB4] mt-1.5">
                {summaryLoading ? "..." : summary?.processingCount ?? 0}
              </div>
              <div className="text-[11px] text-[var(--ip-text-muted)] mt-0.5">In packing</div>
            </div>

            {/* Ready to Ship */}
            <div
              onClick={() => {
                setStatusFilter(
                  statusFilter === OrderStatus.READY_TO_SHIP
                    ? ""
                    : OrderStatus.READY_TO_SHIP
                );
                setPage(1);
              }}
              className={`p-4 rounded-xl border cursor-pointer transition ${
                statusFilter === OrderStatus.READY_TO_SHIP
                  ? "bg-purple-50 border-purple-400 ring-2 ring-purple-100"
                  : "bg-[var(--ip-surface)] border-[var(--ip-border)] hover:border-[var(--ip-border)]"
              } shadow-xs`}
            >
              <div className="text-[11px] font-semibold text-purple-600 uppercase tracking-wider">
                Ready to Ship
              </div>
              <div className="text-xl font-bold text-purple-700 mt-1.5">
                {summaryLoading ? "..." : summary?.readyToShipCount ?? 0}
              </div>
              <div className="text-[11px] text-[var(--ip-text-muted)] mt-0.5">Packed</div>
            </div>

            {/* Shipped */}
            <div
              onClick={() => {
                setStatusFilter(
                  statusFilter === OrderStatus.SHIPPED ? "" : OrderStatus.SHIPPED
                );
                setPage(1);
              }}
              className={`p-4 rounded-xl border cursor-pointer transition ${
                statusFilter === OrderStatus.SHIPPED
                  ? "bg-cyan-50 border-cyan-400 ring-2 ring-cyan-100"
                  : "bg-[var(--ip-surface)] border-[var(--ip-border)] hover:border-[var(--ip-border)]"
              } shadow-xs`}
            >
              <div className="text-[11px] font-semibold text-cyan-600 uppercase tracking-wider">
                Shipped
              </div>
              <div className="text-xl font-bold text-cyan-700 mt-1.5">
                {summaryLoading ? "..." : summary?.shippedCount ?? 0}
              </div>
              <div className="text-[11px] text-[var(--ip-text-muted)] mt-0.5">In transit</div>
            </div>

            {/* Delivered */}
            <div
              onClick={() => {
                setStatusFilter(
                  statusFilter === OrderStatus.DELIVERED
                    ? ""
                    : OrderStatus.DELIVERED
                );
                setPage(1);
              }}
              className={`p-4 rounded-xl border cursor-pointer transition ${
                statusFilter === OrderStatus.DELIVERED
                  ? "bg-emerald-50 border-emerald-400 ring-2 ring-emerald-100"
                  : "bg-[var(--ip-surface)] border-[var(--ip-border)] hover:border-[var(--ip-border)]"
              } shadow-xs`}
            >
              <div className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">
                Delivered
              </div>
              <div className="text-xl font-bold text-emerald-700 mt-1.5">
                {summaryLoading ? "..." : summary?.deliveredCount ?? 0}
              </div>
              <div className="text-[11px] text-[var(--ip-text-muted)] mt-0.5">Completed</div>
            </div>

            {/* Cancelled */}
            <div
              onClick={() => {
                setStatusFilter(
                  statusFilter === OrderStatus.CANCELLED
                    ? ""
                    : OrderStatus.CANCELLED
                );
                setPage(1);
              }}
              className={`p-4 rounded-xl border cursor-pointer transition ${
                statusFilter === OrderStatus.CANCELLED
                  ? "bg-rose-50 border-rose-400 ring-2 ring-rose-100"
                  : "bg-[var(--ip-surface)] border-[var(--ip-border)] hover:border-[var(--ip-border)]"
              } shadow-xs`}
            >
              <div className="text-[11px] font-semibold text-rose-600 uppercase tracking-wider">
                Cancelled
              </div>
              <div className="text-xl font-bold text-rose-700 mt-1.5">
                {summaryLoading ? "..." : summary?.cancelledCount ?? 0}
              </div>
              <div className="text-[11px] text-[var(--ip-text-muted)] mt-0.5">Stock freed</div>
            </div>
          </div>

          {/* TASK 3: Search and Filter Control Bar */}
          <div className="bg-[var(--ip-surface)] p-4 rounded-xl border border-[var(--ip-border)] shadow-xs mb-6 space-y-3">
            {/* Top row: search & reset */}
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="relative flex-1">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--ip-text-muted)]">
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                </div>
                <input
                  type="text"
                  placeholder="Search by order #, customer name, phone or email..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="w-full pl-9 pr-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20"
                />
              </div>

              {hasActiveFilters && (
                <button
                  onClick={clearFilters}
                  className="px-3 py-2 text-xs font-semibold text-[var(--ip-text-secondary)] bg-[var(--ip-bg-secondary)] hover:bg-[var(--ip-border)] rounded-lg transition"
                >
                  Clear Filters
                </button>
              )}
            </div>

            {/* Bottom row: dropdown filters & sorting */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1 border-t border-[var(--ip-divider)]">
              {/* Order Status Filter */}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider mb-1">
                  Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full text-xs py-1.5 px-2.5 border border-[var(--ip-border)] rounded-lg bg-[var(--ip-surface)]"
                >
                  <option value="">All Statuses</option>
                  <option value={OrderStatus.DRAFT}>Draft</option>
                  <option value={OrderStatus.PENDING_APPROVAL}>Pending Approval</option>
                  <option value={OrderStatus.APPROVED}>Approved</option>
                  <option value={OrderStatus.PROCESSING}>Processing</option>
                  <option value={OrderStatus.READY_TO_SHIP}>Ready to Ship</option>
                  <option value={OrderStatus.SHIPPED}>Shipped</option>
                  <option value={OrderStatus.DELIVERED}>Delivered</option>
                  <option value={OrderStatus.CANCELLED}>Cancelled</option>
                  <option value={OrderStatus.REJECTED}>Rejected</option>
                </select>
              </div>

              {/* Payment Status Filter */}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider mb-1">
                  Payment
                </label>
                <select
                  value={paymentStatusFilter}
                  onChange={(e) => {
                    setPaymentStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full text-xs py-1.5 px-2.5 border border-[var(--ip-border)] rounded-lg bg-[var(--ip-surface)]"
                >
                  <option value="">All Payments</option>
                  <option value={PaymentStatus.UNPAID}>Unpaid</option>
                  <option value={PaymentStatus.PENDING}>Pending / Partial</option>
                  <option value={PaymentStatus.PAID}>Paid</option>
                  <option value={PaymentStatus.FAILED}>Failed</option>
                  <option value={PaymentStatus.PARTIALLY_REFUNDED}>Partially Refunded</option>
                  <option value={PaymentStatus.REFUNDED}>Refunded</option>
                </select>
              </div>

              {/* Source Filter */}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider mb-1">
                  Source
                </label>
                <select
                  value={sourceFilter}
                  onChange={(e) => {
                    setSourceFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full text-xs py-1.5 px-2.5 border border-[var(--ip-border)] rounded-lg bg-[var(--ip-surface)]"
                >
                  <option value="">All Sources</option>
                  <option value={OrderSource.MANUAL}>Manual</option>
                  <option value={OrderSource.INSTAGRAM}>Instagram</option>
                  <option value={OrderSource.WEBSITE}>Website</option>
                </select>
              </div>

              {/* Date From */}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPage(1);
                  }}
                  className="w-full text-xs py-1.5 px-2 border border-[var(--ip-border)] rounded-lg bg-[var(--ip-surface)]"
                />
              </div>

              {/* Date To */}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                  className="w-full text-xs py-1.5 px-2 border border-[var(--ip-border)] rounded-lg bg-[var(--ip-surface)]"
                />
              </div>

              {/* Sort By */}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider mb-1">
                  Sort
                </label>
                <div className="flex gap-1">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="w-full text-xs py-1.5 px-2 border border-[var(--ip-border)] rounded-lg bg-[var(--ip-surface)]"
                  >
                    <option value="createdAt">Date Created</option>
                    <option value="totalAmount">Total Amount</option>
                    <option value="orderNumber">Order #</option>
                  </select>
                  <button
                    onClick={() =>
                      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
                    }
                    title="Toggle Sort Direction"
                    className="px-2 py-1 border border-[var(--ip-border)] rounded-lg text-xs bg-[var(--ip-bg-secondary)] hover:bg-[var(--ip-bg-secondary)]"
                  >
                    {sortOrder === "asc" ? "↑" : "↓"}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* TASK 2: Responsive Order Table */}
          <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs overflow-hidden">
            {loading ? (
              <div className="p-8">
                <div className="space-y-4 animate-pulse">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-12 bg-[var(--ip-bg-secondary)] rounded-lg" />
                  ))}
                </div>
              </div>
            ) : error ? (
              <div className="p-8 text-center">
                <div className="text-sm font-medium text-red-600">{error}</div>
                <button
                  onClick={() => setPage(1)}
                  className="mt-3 inline-flex items-center px-3 py-1.5 border border-[var(--ip-border)] rounded-md text-xs text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)]"
                >
                  Retry
                </button>
              </div>
            ) : orders.length === 0 ? (
              <div className="py-16 px-4 text-center">
                <div className="mx-auto w-12 h-12 rounded-full bg-[var(--ip-bg-secondary)] flex items-center justify-center text-[var(--ip-text-muted)] mb-3">
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
                    />
                  </svg>
                </div>
                <h3 className="text-sm font-semibold text-[var(--ip-text)]">
                  No orders found
                </h3>
                <p className="text-xs text-[var(--ip-text-secondary)] mt-1 max-w-sm mx-auto">
                  {hasActiveFilters
                    ? "No orders match your selected search or filter criteria. Try clearing filters."
                    : "Orders received via checkout, WhatsApp or Instagram Direct will appear here."}
                </p>
                {hasActiveFilters && (
                  <button
                    onClick={clearFilters}
                    className="mt-3 inline-flex items-center px-3 py-1.5 text-xs text-[#833AB4] bg-[var(--ip-lavender)] hover:bg-blue-100 rounded-md font-medium"
                  >
                    Clear all filters
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[var(--ip-divider)]">
                  <thead className="bg-[var(--ip-bg-secondary)]">
                    <tr>
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider"
                      >
                        Order Number
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider"
                      >
                        Customer
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider"
                      >
                        Date
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider"
                      >
                        Items
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider"
                      >
                        Total Amount
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider"
                      >
                        Payment
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider"
                      >
                        Status
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider"
                      >
                        Source
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-3.5 text-right text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider"
                      >
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-[var(--ip-surface)] divide-y divide-[var(--ip-divider)]">
                    {orders.map((o) => {
                      const itemCount = o.items
                        ? o.items.reduce((sum, item) => sum + item.quantity, 0)
                        : 0;

                      return (
                        <tr
                          key={o.id}
                          className="hover:bg-[var(--ip-bg-secondary)]/80 transition-colors cursor-pointer"
                          onClick={() =>
                            router.push(
                              `/dashboard/orders/${o.id}?workspace=${encodeURIComponent(
                                currentSlug
                              )}`
                            )
                          }
                        >
                          {/* Order Number */}
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-[#833AB4]">
                            {o.orderNumber}
                          </td>

                          {/* Customer */}
                          <td className="px-6 py-4 whitespace-nowrap text-sm">
                            <div className="font-medium text-[var(--ip-text)]">
                              {o.customer?.name || "Direct Customer"}
                            </div>
                            <div className="text-xs text-[var(--ip-text-secondary)]">
                              {o.customer?.phone || o.customer?.email || "—"}
                            </div>
                          </td>

                          {/* Date */}
                          <td className="px-6 py-4 whitespace-nowrap text-xs text-[var(--ip-text-secondary)]">
                            <div>
                              {new Date(o.createdAt).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </div>
                            <div className="text-[11px] text-[var(--ip-text-muted)]">
                              {new Date(o.createdAt).toLocaleTimeString("en-IN", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </div>
                          </td>

                          {/* Number of Items */}
                          <td className="px-6 py-4 whitespace-nowrap text-xs text-[var(--ip-text-secondary)]">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] font-medium">
                              {itemCount} {itemCount === 1 ? "item" : "items"}
                            </span>
                          </td>

                          {/* Total Amount */}
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-[var(--ip-text)]">
                            {formatOrderCurrency(o.totalAmount, o.currency)}
                          </td>

                          {/* Payment Status Badge */}
                          <td className="px-6 py-4 whitespace-nowrap text-xs">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-semibold text-[11px] ${
                                o.paymentStatus === PaymentStatus.PAID
                                  ? "bg-emerald-100 text-emerald-800"
                                  : o.paymentStatus === PaymentStatus.PENDING
                                  ? "bg-amber-100 text-amber-800"
                                  : o.paymentStatus === PaymentStatus.UNPAID
                                  ? "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]"
                                  : o.paymentStatus === PaymentStatus.FAILED
                                  ? "bg-red-100 text-red-800"
                                  : "bg-purple-100 text-purple-800"
                              }`}
                            >
                              {o.paymentStatus}
                            </span>
                          </td>

                          {/* Order Status Badge */}
                          <td className="px-6 py-4 whitespace-nowrap text-xs">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-semibold text-[11px] ${
                                o.orderStatus === OrderStatus.DELIVERED
                                  ? "bg-emerald-100 text-emerald-800"
                                  : o.orderStatus === OrderStatus.APPROVED
                                  ? "bg-blue-100 text-blue-800"
                                  : o.orderStatus === OrderStatus.PROCESSING
                                  ? "bg-indigo-100 text-indigo-800"
                                  : o.orderStatus === OrderStatus.READY_TO_SHIP
                                  ? "bg-purple-100 text-purple-800"
                                  : o.orderStatus === OrderStatus.SHIPPED
                                  ? "bg-cyan-100 text-cyan-800"
                                  : o.orderStatus === OrderStatus.CANCELLED ||
                                    o.orderStatus === OrderStatus.REJECTED
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {o.orderStatus}
                            </span>
                          </td>

                          {/* Source */}
                          <td className="px-6 py-4 whitespace-nowrap text-xs">
                            <span className="inline-flex items-center text-[var(--ip-text-secondary)] font-medium">
                              {o.source === OrderSource.INSTAGRAM ? (
                                <span className="text-pink-600 flex items-center">
                                  <span className="w-2 h-2 rounded-full bg-pink-500 mr-1.5" />
                                  Instagram
                                </span>
                              ) : o.source === OrderSource.WEBSITE ? (
                                <span className="text-[#833AB4] flex items-center">
                                  <span className="w-2 h-2 rounded-full bg-indigo-500 mr-1.5" />
                                  Website
                                </span>
                              ) : (
                                <span className="text-[var(--ip-text-secondary)] flex items-center">
                                  <span className="w-2 h-2 rounded-full bg-slate-400 mr-1.5" />
                                  Manual
                                </span>
                              )}
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="px-6 py-4 whitespace-nowrap text-right text-xs font-semibold">
                            <Link
                              href={`/dashboard/orders/${o.id}?workspace=${encodeURIComponent(
                                currentSlug
                              )}`}
                              onClick={(e: React.MouseEvent) => e.stopPropagation()}
                              className="text-[#833AB4] hover:text-blue-900 inline-flex items-center"
                            >
                              Details
                              <svg
                                className="w-3.5 h-3.5 ml-1"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M9 5l7 7-7 7"
                                />
                              </svg>
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="px-6 py-3.5 border-t border-[var(--ip-border)] flex items-center justify-between text-xs text-[var(--ip-text-secondary)]">
                <div>
                  Showing {(page - 1) * limit + 1} to{" "}
                  {Math.min(page * limit, totalCount)} of {totalCount} orders
                </div>
                <div className="flex gap-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 border border-[var(--ip-border)] rounded-md disabled:opacity-50 hover:bg-[var(--ip-bg-secondary)] transition"
                  >
                    Previous
                  </button>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 border border-[var(--ip-border)] rounded-md disabled:opacity-50 hover:bg-[var(--ip-bg-secondary)] transition"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

