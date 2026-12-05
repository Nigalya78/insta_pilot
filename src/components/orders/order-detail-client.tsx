"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { type WorkspaceOption } from "@/components/tenant/workspace-switcher";
import { OrderStatus, PaymentStatus, OrderSource, ReservationStatus } from "@prisma/client";
import { formatOrderCurrency } from "./order-list-client";

interface OrderDetailRecord {
  id: string;
  tenantId: string;
  orderNumber: string;
  customerId: string | null;
  source: OrderSource;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  currency: string;
  subtotal: string | number;
  discountAmount: string | number;
  shippingAmount: string | number;
  taxAmount: string | number;
  totalAmount: string | number;
  customerNote: string | null;
  internalNote: string | null;
  deliveryAddressSnapshot: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  customer?: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    createdAt?: string;
  } | null;
  items: Array<{
    id: string;
    productId: string | null;
    variantId: string | null;
    productNameSnapshot: string;
    variantNameSnapshot: string | null;
    skuSnapshot: string;
    optionsSnapshot?: Record<string, unknown> | null;
    quantity: number;
    unitPrice: string | number;
    discountAmount: string | number;
    lineTotal: string | number;
    product?: {
      images?: Array<{ imageUrl: string }>;
    } | null;
  }>;
  reservationLinks?: Array<{
    id: string;
    orderItemId: string;
    reservationId: string;
    quantity: number;
    reservation: {
      id: string;
      status: ReservationStatus;
      quantity: number;
      expiresAt: string | null;
    };
  }>;
  statusHistory?: Array<{
    id: string;
    previousStatus: OrderStatus | null;
    newStatus: OrderStatus;
    note: string | null;
    changedBy: string | null;
    createdAt: string;
  }>;
  payments?: Array<{
    id: string;
    provider: string;
    amount: string | number;
    currency: string;
    status: PaymentStatus;
    paymentMethod: string | null;
    transactionReference: string | null;
    paidAt: string | null;
    createdAt: string;
  }>;
}

interface OrderDetailClientProps {
  workspaces: WorkspaceOption[];
  currentSlug: string;
  initialOrder: OrderDetailRecord;
  allowedTransitions: OrderStatus[];
  userRole?: string;
  user: {
    name?: string | null;
    email?: string | null;
  };
}

export function OrderDetailClient({
  workspaces,
  currentSlug,
  initialOrder,
  allowedTransitions: initialAllowedTransitions,
  userRole = "OWNER",
  user,
}: OrderDetailClientProps) {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [order, setOrder] = useState<OrderDetailRecord>(initialOrder);
  const [allowedTransitions, setAllowedTransitions] = useState<OrderStatus[]>(
    initialAllowedTransitions
  );
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Dialog State
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogAction, setDialogAction] = useState<OrderStatus | null>(null);
  const [dialogReason, setDialogReason] = useState("");
  const [dialogNote, setDialogNote] = useState("");
  const [dialogTracking, setDialogTracking] = useState("");
  const [dialogCourier, setDialogCourier] = useState("");
  const [dialogError, setDialogError] = useState<string | null>(null);

  // Edit internal note state
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [noteValue, setNoteValue] = useState(initialOrder.internalNote || "");
  const [savingNote, setSavingNote] = useState(false);

  const currentWorkspace =
    workspaces.find((w) => w.slug === currentSlug) || workspaces[0];

  // Financial calculations
  const totalPaid = (order.payments || [])
    .filter((p) => p.status === PaymentStatus.PAID)
    .reduce((sum, p) => sum + Number(p.amount), 0);

  const totalRefunded = (order.payments || [])
    .filter((p) => p.status === PaymentStatus.REFUNDED)
    .reduce((sum, p) => sum + Number(p.amount), 0);

  const netPaid = Math.max(0, totalPaid - totalRefunded);
  const totalAmountNum = Number(order.totalAmount);
  const outstandingAmount = Math.max(0, totalAmountNum - netPaid);

  // Delivery Address Snapshot parsed safely
  const address = (order.deliveryAddressSnapshot || {}) as Record<string, string>;

  // Refresh Order & Transitions
  const refreshOrderData = async () => {
    try {
      const [orderRes, transRes] = await Promise.all([
        fetch(`/api/workspaces/${encodeURIComponent(currentSlug)}/orders/${order.id}`),
        fetch(
          `/api/workspaces/${encodeURIComponent(currentSlug)}/orders/${order.id}/transitions`
        ),
      ]);
      if (orderRes.ok) {
        const orderData = await orderRes.json();
        setOrder(orderData);
      }
      if (transRes.ok) {
        const transData = await transRes.json();
        setAllowedTransitions(transData.allowedTransitions || []);
      }
    } catch (err) {
      console.error("Failed to refresh order details:", err);
    }
  };

  // Open action confirmation dialog
  const openActionDialog = (targetStatus: OrderStatus) => {
    setDialogAction(targetStatus);
    setDialogReason("");
    setDialogNote("");
    setDialogTracking("");
    setDialogCourier("");
    setDialogError(null);
    setDialogOpen(true);
  };

  // Execute transition
  const handleExecuteTransition = async () => {
    if (!dialogAction) return;

    if (
      (dialogAction === OrderStatus.REJECTED || dialogAction === OrderStatus.CANCELLED) &&
      !dialogReason.trim()
    ) {
      setDialogError(`A specific reason is required to ${dialogAction.toLowerCase()} this order.`);
      return;
    }

    setActionLoading(true);
    setDialogError(null);

    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(currentSlug)}/orders/${order.id}/transition`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetStatus: dialogAction,
            reason: dialogReason.trim() || undefined,
            note: dialogNote.trim() || undefined,
            trackingNumber: dialogTracking.trim() || undefined,
            courier: dialogCourier.trim() || undefined,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update order status");
      }

      setDialogOpen(false);
      setActionMessage({
        type: "success",
        text: `Order status transitioned to ${dialogAction} successfully.`,
      });
      await refreshOrderData();
      router.refresh();
    } catch (err: unknown) {
      setDialogError(err instanceof Error ? err.message : "Failed to execute transition");
    } finally {
      setActionLoading(false);
    }
  };

  // Save updated internal note
  const handleSaveInternalNote = async () => {
    setSavingNote(true);
    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(currentSlug)}/orders/${order.id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ internalNote: noteValue.trim() }),
        }
      );
      if (!res.ok) {
        throw new Error("Failed to save internal note");
      }
      setOrder((prev) => ({ ...prev, internalNote: noteValue.trim() }));
      setIsEditingNote(false);
      setActionMessage({ type: "success", text: "Internal note saved." });
    } catch (err: unknown) {
      setActionMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save note",
      });
    } finally {
      setSavingNote(false);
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
              href={`/dashboard/orders?workspace=${encodeURIComponent(currentSlug)}`}
              className="hover:text-[#833AB4] transition flex items-center"
            >
              <svg
                className="w-4 h-4 mr-1"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              Orders
            </Link>
            <span className="mx-2">/</span>
            <span className="text-[var(--ip-text)] font-medium">{order.orderNumber}</span>
          </div>

          {/* Feedback Alert Toast */}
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

          {/* Order Header Card & Action Bar */}
          <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs p-6 mb-8">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl font-bold text-[var(--ip-text)] tracking-tight">
                    Order {order.orderNumber}
                  </h1>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-semibold text-xs ${
                      order.orderStatus === OrderStatus.DELIVERED
                        ? "bg-emerald-100 text-emerald-800"
                        : order.orderStatus === OrderStatus.APPROVED
                        ? "bg-blue-100 text-blue-800"
                        : order.orderStatus === OrderStatus.PROCESSING
                        ? "bg-indigo-100 text-indigo-800"
                        : order.orderStatus === OrderStatus.READY_TO_SHIP
                        ? "bg-purple-100 text-purple-800"
                        : order.orderStatus === OrderStatus.SHIPPED
                        ? "bg-cyan-100 text-cyan-800"
                        : order.orderStatus === OrderStatus.CANCELLED ||
                          order.orderStatus === OrderStatus.REJECTED
                        ? "bg-rose-100 text-rose-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {order.orderStatus}
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-semibold text-xs ${
                      order.paymentStatus === PaymentStatus.PAID
                        ? "bg-emerald-100 text-emerald-800"
                        : order.paymentStatus === PaymentStatus.PENDING
                        ? "bg-amber-100 text-amber-800"
                        : order.paymentStatus === PaymentStatus.UNPAID
                        ? "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {order.paymentStatus}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ip-text-secondary)] mt-2">
                  <span>
                    Placed on{" "}
                    {new Date(order.createdAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <span>•</span>
                  <span>Source: {order.source}</span>
                  <span>•</span>
                  <span>Total: {formatOrderCurrency(order.totalAmount, order.currency)}</span>
                </div>
              </div>

              {/* TASK 5: Seller Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-2 lg:pt-0">
                {/* Approve Button (OWNER / ADMIN only) */}
                {allowedTransitions.includes(OrderStatus.APPROVED) &&
                  (userRole === "OWNER" || userRole === "ADMIN") && (
                    <button
                      onClick={() => openActionDialog(OrderStatus.APPROVED)}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#833AB4] hover:bg-[#712F9D] shadow-xs transition"
                    >
                      Approve Order
                    </button>
                  )}

                {/* Start Processing */}
                {allowedTransitions.includes(OrderStatus.PROCESSING) && (
                  <button
                    onClick={() => openActionDialog(OrderStatus.PROCESSING)}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#833AB4] hover:bg-[#712F9D] shadow-xs transition"
                  >
                    Start Processing
                  </button>
                )}

                {/* Ready to Ship */}
                {allowedTransitions.includes(OrderStatus.READY_TO_SHIP) && (
                  <button
                    onClick={() => openActionDialog(OrderStatus.READY_TO_SHIP)}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 shadow-xs transition"
                  >
                    Mark Ready to Ship
                  </button>
                )}

                {/* Mark Shipped */}
                {allowedTransitions.includes(OrderStatus.SHIPPED) && (
                  <button
                    onClick={() => openActionDialog(OrderStatus.SHIPPED)}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-700 shadow-xs transition"
                  >
                    Mark Shipped
                  </button>
                )}

                {/* Mark Delivered */}
                {allowedTransitions.includes(OrderStatus.DELIVERED) && (
                  <button
                    onClick={() => openActionDialog(OrderStatus.DELIVERED)}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 shadow-xs transition"
                  >
                    Mark Delivered
                  </button>
                )}

                {/* Reject Order */}
                {allowedTransitions.includes(OrderStatus.REJECTED) && (
                  <button
                    onClick={() => openActionDialog(OrderStatus.REJECTED)}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 transition"
                  >
                    Reject Order
                  </button>
                )}

                {/* Cancel Order */}
                {allowedTransitions.includes(OrderStatus.CANCELLED) && (
                  <button
                    onClick={() => openActionDialog(OrderStatus.CANCELLED)}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition"
                  >
                    Cancel Order
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
            {/* Left 2 Cols: Order Items, Financials, Timeline, Reservations */}
            <div className="lg:col-span-2 space-y-8">
              {/* TASK 4: Order Items Table */}
              <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs overflow-hidden">
                <div className="px-6 py-4 border-b border-[var(--ip-border)] flex justify-between items-center">
                  <h2 className="text-base font-bold text-[var(--ip-text)]">
                    Order Items ({order.items?.length || 0})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-[var(--ip-divider)]">
                    <thead className="bg-[var(--ip-bg-secondary)] text-[11px] font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                      <tr>
                        <th scope="col" className="px-6 py-3 text-left">
                          Item
                        </th>
                        <th scope="col" className="px-4 py-3 text-left">
                          SKU
                        </th>
                        <th scope="col" className="px-4 py-3 text-right">
                          Price
                        </th>
                        <th scope="col" className="px-4 py-3 text-center">
                          Qty
                        </th>
                        <th scope="col" className="px-6 py-3 text-right">
                          Line Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--ip-divider)] bg-[var(--ip-surface)]">
                      {order.items.map((item) => {
                        const img = item.product?.images?.[0]?.imageUrl;
                        return (
                          <tr key={item.id} className="hover:bg-[var(--ip-bg-secondary)]/50">
                            <td className="px-6 py-4">
                              <div className="flex items-center space-x-3">
                                {img ? (
                                  <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-[var(--ip-border)] shrink-0">
                                    <Image
                                      src={img}
                                      alt={item.productNameSnapshot}
                                      fill
                                      className="object-cover"
                                    />
                                  </div>
                                ) : (
                                  <div className="w-12 h-12 rounded-lg bg-[var(--ip-bg-secondary)] flex items-center justify-center text-[var(--ip-text-muted)] border border-[var(--ip-border)] shrink-0">
                                    <svg
                                      className="w-5 h-5"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                      stroke="currentColor"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={1.5}
                                        d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                                      />
                                    </svg>
                                  </div>
                                )}
                                <div>
                                  <p className="text-sm font-semibold text-[var(--ip-text)]">
                                    {item.productNameSnapshot}
                                  </p>
                                  {item.variantNameSnapshot && (
                                    <p className="text-xs text-[var(--ip-text-secondary)]">
                                      Variant: {item.variantNameSnapshot}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-4 text-xs font-mono text-[var(--ip-text-secondary)]">
                              {item.skuSnapshot}
                            </td>
                            <td className="px-4 py-4 text-xs text-right font-medium text-[var(--ip-text-secondary)]">
                              {formatOrderCurrency(item.unitPrice, order.currency)}
                            </td>
                            <td className="px-4 py-4 text-xs text-center font-medium text-[var(--ip-text)]">
                              {item.quantity}
                            </td>
                            <td className="px-6 py-4 text-sm text-right font-bold text-[var(--ip-text)]">
                              {formatOrderCurrency(item.lineTotal, order.currency)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* TASK 4: Financial Summary Breakdown */}
              <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs p-6">
                <h2 className="text-base font-bold text-[var(--ip-text)] mb-4">
                  Financial Breakdown
                </h2>
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between text-[var(--ip-text-secondary)]">
                    <span>Subtotal</span>
                    <span>{formatOrderCurrency(order.subtotal, order.currency)}</span>
                  </div>
                  {Number(order.discountAmount) > 0 && (
                    <div className="flex justify-between text-emerald-600 font-medium">
                      <span>Order Discounts</span>
                      <span>
                        -{formatOrderCurrency(order.discountAmount, order.currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-[var(--ip-text-secondary)]">
                    <span>Shipping Charges</span>
                    <span>
                      {Number(order.shippingAmount) === 0
                        ? "Free"
                        : formatOrderCurrency(order.shippingAmount, order.currency)}
                    </span>
                  </div>
                  {Number(order.taxAmount) > 0 && (
                    <div className="flex justify-between text-[var(--ip-text-secondary)]">
                      <span>Estimated Taxes</span>
                      <span>{formatOrderCurrency(order.taxAmount, order.currency)}</span>
                    </div>
                  )}
                  <div className="pt-3 border-t border-[var(--ip-border)] flex justify-between text-base font-bold text-[var(--ip-text)]">
                    <span>Total Order Amount</span>
                    <span>{formatOrderCurrency(order.totalAmount, order.currency)}</span>
                  </div>
                  <div className="pt-2 flex justify-between text-xs text-[var(--ip-text-secondary)]">
                    <span>Amount Settled / Paid</span>
                    <span className="font-semibold text-emerald-600">
                      {formatOrderCurrency(netPaid, order.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-[var(--ip-text-secondary)]">
                    <span>Outstanding Balance</span>
                    <span className="font-semibold text-amber-700">
                      {formatOrderCurrency(outstandingAmount, order.currency)}
                    </span>
                  </div>
                </div>
              </div>

              {/* TASK 4: Inventory Reservation Status */}
              <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs p-6">
                <h2 className="text-base font-bold text-[var(--ip-text)] mb-3">
                  Inventory Reservation Status
                </h2>
                {!order.reservationLinks || order.reservationLinks.length === 0 ? (
                  <p className="text-xs text-[var(--ip-text-secondary)]">
                    No physical inventory reservations for this order (made-to-order, custom or untracked).
                  </p>
                ) : (
                  <div className="space-y-3">
                    {order.reservationLinks.map((link) => (
                      <div
                        key={link.id}
                        className="flex items-center justify-between p-3 rounded-lg border border-[var(--ip-divider)] bg-[var(--ip-bg-secondary)]/50 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[var(--ip-text)]">
                            Reserved: {link.quantity} unit(s)
                          </p>
                          <p className="text-[var(--ip-text-muted)] font-mono text-[11px]">
                            Ref: {link.reservation.id}
                          </p>
                        </div>
                        <div className="text-right">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full font-semibold text-[11px] ${
                              link.reservation.status === ReservationStatus.COMMITTED
                                ? "bg-emerald-100 text-emerald-800"
                                : link.reservation.status === ReservationStatus.RESERVED
                                ? "bg-blue-100 text-blue-800"
                                : link.reservation.status === ReservationStatus.EXPIRED
                                ? "bg-red-100 text-red-800"
                                : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]"
                            }`}
                          >
                            {link.reservation.status}
                          </span>
                          {link.reservation.expiresAt &&
                            link.reservation.status === ReservationStatus.RESERVED && (
                              <p className="text-[10px] text-[var(--ip-text-muted)] mt-1">
                                Holds until:{" "}
                                {new Date(link.reservation.expiresAt).toLocaleTimeString()}
                              </p>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* TASK 4: Payment History Records */}
              <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs p-6">
                <h2 className="text-base font-bold text-[var(--ip-text)] mb-3">
                  Payment History
                </h2>
                {!order.payments || order.payments.length === 0 ? (
                  <p className="text-xs text-[var(--ip-text-secondary)]">
                    No payment transactions recorded for this order yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--ip-divider)]">
                    {order.payments.map((p) => (
                      <div
                        key={p.id}
                        className="py-3 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[var(--ip-text)]">
                              {p.paymentMethod || p.provider}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                p.status === PaymentStatus.PAID
                                  ? "bg-emerald-100 text-emerald-800"
                                  : p.status === PaymentStatus.PENDING
                                  ? "bg-amber-100 text-amber-800"
                                  : p.status === PaymentStatus.REFUNDED
                                  ? "bg-purple-100 text-purple-800"
                                  : "bg-red-100 text-red-800"
                              }`}
                            >
                              {p.status}
                            </span>
                          </div>
                          {p.transactionReference && (
                            <p className="text-[11px] font-mono text-[var(--ip-text-secondary)] mt-0.5">
                              Ref: {p.transactionReference}
                            </p>
                          )}
                          <p className="text-[11px] text-[var(--ip-text-muted)] mt-0.5">
                            {new Date(p.createdAt).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </div>
                        <div className="text-right font-bold text-sm text-[var(--ip-text)]">
                          {formatOrderCurrency(p.amount, p.currency)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* TASK 4: Order Status Timeline */}
              <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs p-6">
                <h2 className="text-base font-bold text-[var(--ip-text)] mb-4">
                  Order Status Timeline
                </h2>
                {!order.statusHistory || order.statusHistory.length === 0 ? (
                  <p className="text-xs text-[var(--ip-text-secondary)]">No status events logged.</p>
                ) : (
                  <ol className="relative border-l border-[var(--ip-border)] ml-3 space-y-5">
                    {order.statusHistory.map((h) => (
                      <li key={h.id} className="ml-6">
                        <span className="absolute -left-2.5 flex items-center justify-center w-5 h-5 bg-blue-100 rounded-full ring-4 ring-white text-[#833AB4]">
                          <span className="w-1.5 h-1.5 bg-[#833AB4] rounded-full" />
                        </span>
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <p className="text-xs font-semibold text-[var(--ip-text)]">
                            {h.previousStatus ? `${h.previousStatus} → ` : ""}
                            {h.newStatus}
                          </p>
                          <time className="text-[11px] text-[var(--ip-text-muted)]">
                            {new Date(h.createdAt).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </time>
                        </div>
                        {h.note && (
                          <p className="text-xs text-[var(--ip-text-secondary)] mt-1 bg-[var(--ip-bg-secondary)] p-2 rounded-md">
                            {h.note}
                          </p>
                        )}
                        {h.changedBy && (
                          <p className="text-[10px] text-[var(--ip-text-muted)] mt-0.5">
                            By: {h.changedBy}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>

            {/* Right Column: Customer Info, Shipping Address, Notes */}
            <div className="space-y-8">
              {/* TASK 4: Customer Information */}
              <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs p-6">
                <h2 className="text-base font-bold text-[var(--ip-text)] mb-4">
                  Customer Profile
                </h2>
                <div className="space-y-3 text-xs">
                  <div>
                    <span className="text-[var(--ip-text-muted)] uppercase tracking-wider text-[10px] font-semibold">
                      Full Name
                    </span>
                    <p className="text-sm font-semibold text-[var(--ip-text)] mt-0.5">
                      {order.customer?.name || "Guest Customer"}
                    </p>
                  </div>
                  <div>
                    <span className="text-[var(--ip-text-muted)] uppercase tracking-wider text-[10px] font-semibold">
                      Phone Number
                    </span>
                    <p className="text-sm font-mono text-[var(--ip-text)] mt-0.5">
                      {order.customer?.phone || address.phone || "—"}
                    </p>
                  </div>
                  <div>
                    <span className="text-[var(--ip-text-muted)] uppercase tracking-wider text-[10px] font-semibold">
                      Email Address
                    </span>
                    <p className="text-sm text-[var(--ip-text)] mt-0.5">
                      {order.customer?.email || "—"}
                    </p>
                  </div>

                  {order.customerId && (
                    <div className="pt-2">
                      <Link
                        href={`/dashboard/customers/${order.customerId}?workspace=${encodeURIComponent(
                          currentSlug
                        )}`}
                        className="text-xs text-[#833AB4] hover:text-blue-800 font-semibold inline-flex items-center"
                      >
                        View full customer history →
                      </Link>
                    </div>
                  )}
                </div>
              </div>

              {/* TASK 4: Delivery Address (Snapshot Immutability) */}
              <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs p-6">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-base font-bold text-[var(--ip-text)]">
                    Delivery Address
                  </h2>
                  <span className="text-[10px] font-mono uppercase bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] px-1.5 py-0.5 rounded">
                    Snapshot
                  </span>
                </div>
                <div className="text-xs text-[var(--ip-text-secondary)] space-y-1">
                  <p className="font-semibold text-[var(--ip-text)]">{address.fullName}</p>
                  <p>{address.addressLine1}</p>
                  {address.addressLine2 && <p>{address.addressLine2}</p>}
                  <p>
                    {address.city}, {address.state} - {address.pincode}
                  </p>
                  <p>{address.country || "IN"}</p>
                  <p className="text-[var(--ip-text-secondary)] font-mono text-[11px] pt-1">
                    Contact: {address.phone}
                  </p>
                </div>
              </div>

              {/* TASK 4: Customer Note */}
              {order.customerNote && (
                <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs p-6">
                  <h2 className="text-base font-bold text-[var(--ip-text)] mb-2">
                    Customer Note
                  </h2>
                  <p className="text-xs text-[var(--ip-text-secondary)] bg-amber-50/50 p-3 rounded-lg border border-amber-100">
                    {order.customerNote}
                  </p>
                </div>
              )}

              {/* TASK 4: Internal Seller Note */}
              <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs p-6">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-base font-bold text-[var(--ip-text)]">
                    Internal Seller Note
                  </h2>
                  {!isEditingNote && (
                    <button
                      onClick={() => setIsEditingNote(true)}
                      className="text-xs text-[#833AB4] hover:text-blue-800 font-medium"
                    >
                      Edit
                    </button>
                  )}
                </div>

                {isEditingNote ? (
                  <div className="space-y-3">
                    <textarea
                      rows={3}
                      value={noteValue}
                      onChange={(e) => setNoteValue(e.target.value)}
                      placeholder="Add confidential seller notes or dispatch reminders..."
                      className="w-full text-xs p-2.5 border border-[var(--ip-border)] rounded-lg focus:outline-hidden focus:ring-2 focus:ring-[#833AB4]/20"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => {
                          setNoteValue(order.internalNote || "");
                          setIsEditingNote(false);
                        }}
                        className="px-3 py-1.5 border border-[var(--ip-border)] rounded-md text-xs text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)]"
                      >
                        Cancel
                      </button>
                      <button
                        disabled={savingNote}
                        onClick={handleSaveInternalNote}
                        className="px-3 py-1.5 bg-[#833AB4] text-white rounded-md text-xs font-medium hover:bg-[#712F9D] disabled:opacity-50"
                      >
                        {savingNote ? "Saving..." : "Save Note"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--ip-text-secondary)] italic">
                    {order.internalNote || "No internal notes recorded."}
                  </p>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Action Confirmation Dialog Modal */}
      {dialogOpen && dialogAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-[var(--ip-surface)] rounded-xl shadow-xl max-w-md w-full p-6 border border-[var(--ip-border)]">
            <h2 className="text-lg font-bold text-[var(--ip-text)] mb-2">
              Confirm Action: {dialogAction}
            </h2>
            <p className="text-xs text-[var(--ip-text-secondary)] mb-4">
              Are you sure you want to transition Order {order.orderNumber} to{" "}
              <strong className="text-[var(--ip-text)]">{dialogAction}</strong>?
            </p>

            {dialogError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-600">
                {dialogError}
              </div>
            )}

            {/* Inputs for Rejection or Cancellation */}
            {(dialogAction === OrderStatus.REJECTED ||
              dialogAction === OrderStatus.CANCELLED) && (
              <div className="mb-4">
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                  Reason <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Customer requested cancellation / Stock defect"
                  value={dialogReason}
                  onChange={(e) => setDialogReason(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-xs"
                />
              </div>
            )}

            {/* Tracking Number / Courier for Shipped */}
            {dialogAction === OrderStatus.SHIPPED && (
              <div className="space-y-3 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                    Courier Partner (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. BlueDart / Delhivery / DTDC"
                    value={dialogCourier}
                    onChange={(e) => setDialogCourier(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                    Tracking Number (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. AWB123456789"
                    value={dialogTracking}
                    onChange={(e) => setDialogTracking(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-xs"
                  />
                </div>
              </div>
            )}

            {/* Note */}
            <div className="mb-5">
              <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                Optional Audit Note
              </label>
              <textarea
                rows={2}
                placeholder="Additional audit note..."
                value={dialogNote}
                onChange={(e) => setDialogNote(e.target.value)}
                className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDialogOpen(false)}
                className="px-4 py-2 border border-[var(--ip-border)] rounded-lg text-xs font-semibold text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleExecuteTransition}
                className={`px-4 py-2 rounded-lg text-xs font-semibold text-white ${
                  dialogAction === OrderStatus.CANCELLED ||
                  dialogAction === OrderStatus.REJECTED
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-[#833AB4] hover:bg-[#712F9D]"
                } disabled:opacity-50`}
              >
                {actionLoading ? "Processing..." : `Confirm ${dialogAction}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

