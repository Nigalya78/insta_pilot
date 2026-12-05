"use client";

import { useState, useEffect, useCallback, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { type WorkspaceOption } from "@/components/tenant/workspace-switcher";
import { OrderStatus, OrderSource } from "@prisma/client";
import { PaymentMethod } from "@/lib/payment/types";
import { formatOrderCurrency } from "./order-list-client";

interface CustomerAddress {
  id: string;
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  state: string;
  country: string;
  pincode: string;
  isDefault: boolean;
}

interface CustomerOption {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  addresses?: CustomerAddress[];
}

interface ProductVariantOption {
  id: string;
  variantName: string;
  sku: string;
  price: string | number;
  isActive: boolean;
  inventory?: {
    physicalStock: number;
    reservedQuantity: number;
    availableQuantity: number;
    trackingMode: string;
    isAcceptingOrders: boolean;
    productionDurationDays?: number;
    preparationBufferDays?: number;
  } | null;
}

interface ProductOption {
  id: string;
  name: string;
  slug: string;
  status: string;
  productType: string;
  images?: Array<{ imageUrl: string }>;
  variants: ProductVariantOption[];
  inventory?: Array<{
    variantId?: string | null;
    physicalStock: number;
    reservedQuantity: number;
    availableQuantity: number;
    trackingMode: string;
    isAcceptingOrders: boolean;
    productionDurationDays?: number;
    preparationBufferDays?: number;
  }>;
}

interface OrderCartItem {
  productId: string;
  variantId: string;
  productName: string;
  variantName: string | null;
  sku: string;
  unitPrice: number;
  quantity: number;
  discountAmount: number;
  lineTotal: number;
  imageUrl: string | null;
  availableStock: number;
  physicalStock: number;
  trackingMode: string;
  isMadeToOrder: boolean;
  productionLeadTimeDays: number;
  hasStockWarning: boolean;
  allowPriceOverride?: boolean;
  priceOverrideReason?: string;
}

interface PricingSummary {
  subtotal: number;
  discountAmount: number;
  shippingAmount: number;
  taxAmount: number;
  totalAmount: number;
  canFulfill: boolean;
}

interface CreateOrderClientProps {
  workspaces: WorkspaceOption[];
  currentSlug: string;
  userRole?: string;
  user: {
    name?: string | null;
    email?: string | null;
  };
}

export function CreateOrderClient({
  workspaces,
  currentSlug,
  userRole,
  user,
}: CreateOrderClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Workspace
  const currentWorkspace =
    workspaces.find((w) => w.slug === currentSlug) || workspaces[0];

  // Customer State
  const [customerMode, setCustomerMode] = useState<"search" | "new">("search");
  const [customerSearchTerm, setCustomerSearchTerm] = useState("");
  const [customerSearchResults, setCustomerSearchResults] = useState<CustomerOption[]>([]);
  const [searchingCustomers, setSearchingCustomers] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerOption | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");

  // New Customer Form State
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerEmail, setNewCustomerEmail] = useState("");

  // New Address Form State
  const [newFullName, setNewFullName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newAddressLine1, setNewAddressLine1] = useState("");
  const [newAddressLine2, setNewAddressLine2] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newState, setNewState] = useState("");
  const [newPincode, setNewPincode] = useState("");
  const [showAddNewAddress, setShowAddNewAddress] = useState(false);

  // Product Search & Selection State
  const [productSearchTerm, setProductSearchTerm] = useState("");
  const [productSearchResults, setProductSearchResults] = useState<ProductOption[]>([]);
  const [searchingProducts, setSearchingProducts] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<ProductOption | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [itemQuantity, setItemQuantity] = useState<number>(1);
  const [itemDiscount, setItemDiscount] = useState<number>(0);

  // Cart State
  const [cartItems, setCartItems] = useState<OrderCartItem[]>([]);
  const [orderDiscount, setOrderDiscount] = useState<number>(0);
  const [shippingAmount, setShippingAmount] = useState<number>(0);
  const [taxAmount, setTaxAmount] = useState<number>(0);

  // Pricing engine summary
  const [pricingSummary, setPricingSummary] = useState<PricingSummary>({
    subtotal: 0,
    discountAmount: 0,
    shippingAmount: 0,
    taxAmount: 0,
    totalAmount: 0,
    canFulfill: true,
  });
  const [calculatingPricing, setCalculatingPricing] = useState(false);

  // Order Details
  const [customerNote, setCustomerNote] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [orderSource] = useState<OrderSource>(OrderSource.MANUAL);

  // Payment Recording
  const [recordInitialPayment, setRecordInitialPayment] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [paymentAmount, setPaymentAmount] = useState<string>("");
  const [transactionReference, setTransactionReference] = useState<string>("");
  const [paymentNote, setPaymentNote] = useState<string>("");

  // Confirmation & Submission
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderCreatedSuccess, setOrderCreatedSuccess] = useState<{
    orderNumber: string;
    id: string;
    status: OrderStatus;
  } | null>(null);

  const isReadOnly = userRole === "VIEWER";

  // 1. Search Customers debounced
  useEffect(() => {
    if (customerMode !== "search" || !customerSearchTerm.trim()) {
      return;
    }

    const timer = setTimeout(async () => {
      setSearchingCustomers(true);
      try {
        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(currentSlug)}/customers?search=${encodeURIComponent(
            customerSearchTerm
          )}&limit=8`
        );
        if (res.ok) {
          const data = await res.json();
          setCustomerSearchResults(data.customers || []);
        }
      } catch (err) {
        console.error("Error searching customers:", err);
      } finally {
        setSearchingCustomers(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [customerSearchTerm, customerMode, currentSlug]);

  // Handle Customer Selection
  const handleSelectCustomer = (customer: CustomerOption) => {
    setSelectedCustomer(customer);
    setCustomerSearchResults([]);
    setCustomerSearchTerm("");
    setShowAddNewAddress(false);

    // Select default address if available
    if (customer.addresses && customer.addresses.length > 0) {
      const defaultAddr = customer.addresses.find((a) => a.isDefault) || customer.addresses[0];
      setSelectedAddressId(defaultAddr.id);
      setNewFullName(defaultAddr.fullName);
      setNewPhone(defaultAddr.phone);
    } else {
      setSelectedAddressId("");
      setShowAddNewAddress(true);
      setNewFullName(customer.name);
      setNewPhone(customer.phone || "");
    }
  };

  // 2. Search Products debounced
  useEffect(() => {
    const timer = setTimeout(async () => {
      setSearchingProducts(true);
      try {
        const query = productSearchTerm.trim()
          ? `&search=${encodeURIComponent(productSearchTerm.trim())}`
          : "";
        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(currentSlug)}/products?status=ACTIVE&limit=12${query}`
        );
        if (res.ok) {
          const data = await res.json();
          setProductSearchResults(data.products || []);
        }
      } catch (err) {
        console.error("Error searching products:", err);
      } finally {
        setSearchingProducts(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [productSearchTerm, currentSlug]);

  // Handle Product Selection
  const handleSelectProduct = (prod: ProductOption) => {
    setSelectedProduct(prod);
    const activeVars = prod.variants.filter((v) => v.isActive);
    if (activeVars.length > 0) {
      setSelectedVariantId(activeVars[0].id);
    } else {
      setSelectedVariantId("");
    }
    setItemQuantity(1);
    setItemDiscount(0);
  };

  // 3. Recalculate totals via Backend Pricing Engine
  const recalculateTotals = useCallback(
    async (items: OrderCartItem[], disc: number, ship: number, tax: number) => {
      if (items.length === 0) {
        setPricingSummary({
          subtotal: 0,
          discountAmount: disc,
          shippingAmount: ship,
          taxAmount: tax,
          totalAmount: Math.max(0, ship + tax - disc),
          canFulfill: true,
        });
        return;
      }

      setCalculatingPricing(true);
      try {
        const payload = {
          items: items.map((it) => ({
            productId: it.productId,
            variantId: it.variantId,
            quantity: it.quantity,
            discountAmount: it.discountAmount,
            unitPrice: it.unitPrice,
            allowPriceOverride: it.allowPriceOverride,
            priceOverrideReason: it.priceOverrideReason,
          })),
          discountAmount: disc,
          shippingAmount: ship,
          taxAmount: tax,
        };

        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(currentSlug)}/orders/preview`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );

        if (res.ok) {
          const data = await res.json();
          setPricingSummary({
            subtotal: Number(data.subtotal),
            discountAmount: Number(data.discountAmount),
            shippingAmount: Number(data.shippingAmount),
            taxAmount: Number(data.taxAmount),
            totalAmount: Number(data.totalAmount),
            canFulfill: data.canFulfill,
          });

          // Sync stock warnings or updated prices back to cart
          setCartItems((prev) =>
            prev.map((cartIt, idx) => {
              const returnedItem = data.items?.[idx];
              if (!returnedItem) return cartIt;
              return {
                ...cartIt,
                unitPrice: Number(returnedItem.unitPrice),
                lineTotal: Number(returnedItem.lineTotal),
                availableStock: returnedItem.availableStock,
                physicalStock: returnedItem.physicalStock,
                trackingMode: returnedItem.trackingMode,
                isMadeToOrder: returnedItem.isMadeToOrder,
                productionLeadTimeDays: returnedItem.productionLeadTimeDays,
                hasStockWarning: returnedItem.hasStockWarning,
              };
            })
          );
        }
      } catch (err) {
        console.error("Error previewing order totals:", err);
      } finally {
        setCalculatingPricing(false);
      }
    },
    [currentSlug]
  );

  // Trigger preview when items or financial adjustments change
  useEffect(() => {
    const timer = setTimeout(() => {
      recalculateTotals(cartItems, orderDiscount, shippingAmount, taxAmount);
    }, 250);
    return () => clearTimeout(timer);
  }, [cartItems, orderDiscount, shippingAmount, taxAmount, recalculateTotals]);

  // Add Item to Cart
  const handleAddToCart = () => {
    if (!selectedProduct) return;

    const activeVars = selectedProduct.variants.filter((v) => v.isActive);
    const variant = activeVars.find((v) => v.id === selectedVariantId) || activeVars[0];
    if (!variant) {
      setActionError("Please select an active variant.");
      return;
    }

    if (itemQuantity < 1) {
      setActionError("Quantity must be at least 1.");
      return;
    }

    // Resolve inventory info
    const inv = variant.inventory ?? selectedProduct.inventory?.find((i) => i.variantId === null);
    const trackingMode = inv?.trackingMode || "TRACK_QUANTITY";
    const isMadeToOrder = trackingMode === "MADE_TO_ORDER";
    const availableStock = inv?.availableQuantity ?? 0;
    const physicalStock = inv?.physicalStock ?? 0;
    const productionLeadTimeDays = (inv?.productionDurationDays ?? 3) + (inv?.preparationBufferDays ?? 0);
    const unitPrice = typeof variant.price === "number" ? variant.price : Number(variant.price);
    const lineTotal = Math.max(0, unitPrice * itemQuantity - itemDiscount);
    const hasStockWarning = !isMadeToOrder && trackingMode === "TRACK_QUANTITY" && availableStock < itemQuantity;

    // Check if variant already exists in cart
    const existingIndex = cartItems.findIndex((it) => it.variantId === variant.id);

    let updatedCart: OrderCartItem[];
    if (existingIndex > -1) {
      const existing = cartItems[existingIndex];
      const newQty = existing.quantity + itemQuantity;
      const newDiscount = existing.discountAmount + itemDiscount;
      const newLineTotal = Math.max(0, existing.unitPrice * newQty - newDiscount);
      const updatedItem: OrderCartItem = {
        ...existing,
        quantity: newQty,
        discountAmount: newDiscount,
        lineTotal: newLineTotal,
        hasStockWarning: !isMadeToOrder && trackingMode === "TRACK_QUANTITY" && availableStock < newQty,
      };
      updatedCart = [...cartItems];
      updatedCart[existingIndex] = updatedItem;
    } else {
      const newItem: OrderCartItem = {
        productId: selectedProduct.id,
        variantId: variant.id,
        productName: selectedProduct.name,
        variantName: variant.variantName,
        sku: variant.sku,
        unitPrice,
        quantity: itemQuantity,
        discountAmount: itemDiscount,
        lineTotal,
        imageUrl: selectedProduct.images?.[0]?.imageUrl || null,
        availableStock,
        physicalStock,
        trackingMode,
        isMadeToOrder,
        productionLeadTimeDays,
        hasStockWarning,
      };
      updatedCart = [...cartItems, newItem];
    }

    setCartItems(updatedCart);
    recalculateTotals(updatedCart, orderDiscount, shippingAmount, taxAmount);

    // Reset selection fields
    setSelectedProduct(null);
    setItemQuantity(1);
    setItemDiscount(0);
  };

  // Modify cart item quantity
  const handleUpdateQuantity = (index: number, newQty: number) => {
    if (newQty < 1) return;
    const updated = [...cartItems];
    const item = updated[index];
    item.quantity = newQty;
    item.lineTotal = Math.max(0, item.unitPrice * newQty - item.discountAmount);
    item.hasStockWarning =
      !item.isMadeToOrder && item.trackingMode === "TRACK_QUANTITY" && item.availableStock < newQty;
    setCartItems(updated);
    recalculateTotals(updated, orderDiscount, shippingAmount, taxAmount);
  };

  // Remove item from cart
  const handleRemoveItem = (index: number) => {
    const updated = cartItems.filter((_, i) => i !== index);
    setCartItems(updated);
    recalculateTotals(updated, orderDiscount, shippingAmount, taxAmount);
  };

  // Validation helper before opening Review
  const validateBeforeReview = (): string | null => {
    if (customerMode === "search") {
      if (!selectedCustomer) {
        return "Please search and select an existing customer or toggle to Create New Customer.";
      }
      if (!selectedAddressId && !showAddNewAddress) {
        return "Please select or add a delivery address for the customer.";
      }
    } else {
      if (!newCustomerName.trim()) {
        return "Customer name is required.";
      }
      if (!newCustomerPhone.trim() && !newCustomerEmail.trim()) {
        return "Either a contact phone number or email address is required for the customer.";
      }
    }

    // Delivery address validation
    if (customerMode === "new" || showAddNewAddress) {
      if (!newFullName.trim()) return "Delivery recipient full name is required.";
      if (!newPhone.trim()) return "Delivery recipient phone is required.";
      if (!newAddressLine1.trim()) return "Address Line 1 is required.";
      if (!newCity.trim()) return "City is required.";
      if (!newState.trim()) return "State is required.";
      if (!newPincode.trim()) return "Postal code (Pincode) is required.";
    }

    if (cartItems.length === 0) {
      return "Order must contain at least one product item.";
    }

    if (recordInitialPayment) {
      const pAmt = parseFloat(paymentAmount);
      if (isNaN(pAmt) || pAmt <= 0) {
        return "Please enter a valid positive payment amount.";
      }
      if (pAmt > pricingSummary.totalAmount) {
        return `Payment amount (₹${pAmt.toFixed(2)}) cannot exceed total order amount (₹${pricingSummary.totalAmount.toFixed(2)}).`;
      }
    }

    return null;
  };

  const handleOpenReview = () => {
    setActionError(null);
    if (isReadOnly) {
      setActionError("Viewers have read-only permissions. Only Owners, Admins, or Agents can create orders.");
      return;
    }
    const err = validateBeforeReview();
    if (err) {
      setActionError(err);
      return;
    }
    setReviewModalOpen(true);
  };

  // Submission handler
  const handleConfirmOrder = async (
    targetStatus: typeof OrderStatus.DRAFT | typeof OrderStatus.PENDING_APPROVAL
  ) => {
    setActionError(null);
    setSubmittingOrder(true);

    try {
      // Build customer & address payload
      const payload: Record<string, unknown> = {
        source: orderSource,
        orderStatus: targetStatus,
        currency: "INR",
        discountAmount: orderDiscount,
        shippingAmount,
        taxAmount,
        customerNote: customerNote.trim() || undefined,
        internalNote: internalNote.trim() || undefined,
        // Reservation policy: only reserve stock for PENDING_APPROVAL
        reserveStock: targetStatus === OrderStatus.PENDING_APPROVAL,
        reservationDurationMinutes: 15,
        items: cartItems.map((it) => ({
          productId: it.productId,
          variantId: it.variantId,
          quantity: it.quantity,
          discountAmount: it.discountAmount,
          unitPrice: it.unitPrice,
          allowPriceOverride: it.allowPriceOverride,
          priceOverrideReason: it.priceOverrideReason,
        })),
      };

      if (customerMode === "search" && selectedCustomer) {
        payload.customerId = selectedCustomer.id;
        if (showAddNewAddress) {
          payload.deliveryAddress = {
            fullName: newFullName.trim(),
            phone: newPhone.trim(),
            addressLine1: newAddressLine1.trim(),
            addressLine2: newAddressLine2.trim() || undefined,
            city: newCity.trim(),
            state: newState.trim(),
            country: "IN",
            pincode: newPincode.trim(),
          };
        } else if (selectedAddressId) {
          payload.customerAddressId = selectedAddressId;
        }
      } else {
        payload.customer = {
          name: newCustomerName.trim(),
          phone: newCustomerPhone.trim() || undefined,
          email: newCustomerEmail.trim() || undefined,
        };
        payload.deliveryAddress = {
          fullName: newFullName.trim() || newCustomerName.trim(),
          phone: newPhone.trim() || newCustomerPhone.trim(),
          addressLine1: newAddressLine1.trim(),
          addressLine2: newAddressLine2.trim() || undefined,
          city: newCity.trim(),
          state: newState.trim(),
          country: "IN",
          pincode: newPincode.trim(),
        };
      }

      // Initial Payment Recording
      if (recordInitialPayment && paymentAmount) {
        payload.initialPayment = {
          amount: parseFloat(paymentAmount),
          paymentMethod,
          transactionReference: transactionReference.trim() || undefined,
          paidAt: new Date().toISOString(),
          note: paymentNote.trim() || undefined,
        };
      }

      const res = await fetch(`/api/workspaces/${encodeURIComponent(currentSlug)}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to create order");
      }

      const created = data.order;
      setOrderCreatedSuccess({
        orderNumber: created.orderNumber,
        id: created.id,
        status: created.orderStatus,
      });

      // Redirect after brief visual feedback
      setTimeout(() => {
        startTransition(() => {
          router.push(`/dashboard/orders/${created.id}?workspace=${encodeURIComponent(currentSlug)}`);
        });
      }, 1200);
    } catch (err: unknown) {
      console.error("Order creation error:", err);
      setActionError(err instanceof Error ? err.message : "An unexpected error occurred");
    } finally {
      setSubmittingOrder(false);
    }
  };

  // Active address snapshot for review preview
  const getReviewAddressSummary = () => {
    if (customerMode === "new" || showAddNewAddress) {
      return `${newFullName} | ${newPhone} | ${newAddressLine1}, ${newCity}, ${newState} - ${newPincode}`;
    }
    if (selectedCustomer?.addresses) {
      const addr = selectedCustomer.addresses.find((a) => a.id === selectedAddressId);
      if (addr) {
        return `${addr.fullName} | ${addr.phone} | ${addr.addressLine1}, ${addr.city}, ${addr.state} - ${addr.pincode}`;
      }
    }
    return "Address specified upon creation";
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
          {/* Header & Breadcrumb */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
            <div>
              <div className="flex items-center space-x-2 text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider mb-1">
                <Link
                  href={`/dashboard/orders?workspace=${encodeURIComponent(currentSlug)}`}
                  className="hover:text-[#833AB4] transition"
                >
                  Orders
                </Link>
                <span>/</span>
                <span className="text-[var(--ip-text)]">New Manual Order</span>
              </div>
              <h1 className="text-2xl font-bold text-[var(--ip-text)] tracking-tight">
                Create Order
              </h1>
            </div>

            <Link
              href={`/dashboard/orders?workspace=${encodeURIComponent(currentSlug)}`}
              className="inline-flex items-center px-3.5 py-2 text-sm font-medium text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg hover:bg-[var(--ip-bg-secondary)] transition self-start sm:self-auto"
            >
              Cancel
            </Link>
          </div>

          {/* Top Error Alert */}
          {actionError && (
            <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start space-x-3">
              <svg className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <div className="flex-1">
                <span className="font-semibold">Unable to proceed: </span>
                {actionError}
              </div>
            </div>
          )}

          {/* Success Banner */}
          {orderCreatedSuccess && (
            <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <svg className="w-6 h-6 text-emerald-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <div>
                  <div className="font-bold">
                    Order {orderCreatedSuccess.orderNumber} created successfully!
                  </div>
                  <div className="text-xs text-emerald-700 mt-0.5">
                    Status: {orderCreatedSuccess.status}. Redirecting to order details...
                  </div>
                </div>
              </div>
              <div className="animate-spin h-5 w-5 border-2 border-emerald-600 border-t-transparent rounded-full" />
            </div>
          )}

          {/* Two-Column Form Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left Column: Form Details (8 cols) */}
            <div className="lg:col-span-7 xl:col-span-8 space-y-8">
              {/* SECTION 1: Customer Selection */}
              <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs p-6">
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-[var(--ip-divider)]">
                  <div className="flex items-center space-x-2">
                    <span className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-100 text-[#833AB4] text-xs font-bold">
                      1
                    </span>
                    <h2 className="text-base font-bold text-[var(--ip-text)]">
                      Customer & Delivery Address
                    </h2>
                  </div>

                  {/* Mode Toggle */}
                  <div className="flex items-center p-0.5 rounded-lg bg-[var(--ip-bg-secondary)] text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerMode("search");
                        setSelectedCustomer(null);
                        setShowAddNewAddress(false);
                      }}
                      className={`px-3 py-1.5 rounded-md transition ${
                        customerMode === "search"
                          ? "bg-[var(--ip-surface)] text-[var(--ip-text)] shadow-xs font-semibold"
                          : "text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
                      }`}
                    >
                      Existing Customer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerMode("new");
                        setSelectedCustomer(null);
                      }}
                      className={`px-3 py-1.5 rounded-md transition ${
                        customerMode === "new"
                          ? "bg-[var(--ip-surface)] text-[var(--ip-text)] shadow-xs font-semibold"
                          : "text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
                      }`}
                    >
                      New Customer
                    </button>
                  </div>
                </div>

                {customerMode === "search" ? (
                  <div className="space-y-4">
                    {!selectedCustomer ? (
                      <div>
                        <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                          Search Customer by Name, Phone, or Email
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            value={customerSearchTerm}
                            onChange={(e) => {
                              const val = e.target.value;
                              setCustomerSearchTerm(val);
                              if (!val.trim()) {
                                setCustomerSearchResults([]);
                              }
                            }}
                            placeholder="e.g. Priya Sharma, 9876543210, priya@gmail.com..."
                            className="w-full px-3.5 py-2.5 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
                          />
                          {searchingCustomers && (
                            <div className="absolute right-3 top-3">
                              <svg className="animate-spin h-4 w-4 text-[#833AB4]" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                              </svg>
                            </div>
                          )}
                        </div>

                        {/* Customer Search Results Dropdown */}
                        {customerSearchResults.length > 0 && (
                          <div className="mt-2 border border-[var(--ip-border)] rounded-lg bg-[var(--ip-surface)] shadow-md divide-y divide-[var(--ip-divider)] max-h-60 overflow-y-auto">
                            {customerSearchResults.map((cust) => (
                              <button
                                key={cust.id}
                                type="button"
                                onClick={() => handleSelectCustomer(cust)}
                                className="w-full text-left px-4 py-3 hover:bg-[var(--ip-lavender)]/60 transition flex items-center justify-between group"
                              >
                                <div>
                                  <div className="text-sm font-semibold text-[var(--ip-text)] group-hover:text-[#833AB4]">
                                    {cust.name}
                                  </div>
                                  <div className="text-xs text-[var(--ip-text-secondary)] mt-0.5 flex items-center space-x-3">
                                    {cust.phone && <span>Phone: {cust.phone}</span>}
                                    {cust.email && <span>Email: {cust.email}</span>}
                                  </div>
                                </div>
                                <span className="text-xs font-semibold text-[#833AB4] opacity-0 group-hover:opacity-100 transition">
                                  Select &rarr;
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        {customerSearchTerm && !searchingCustomers && customerSearchResults.length === 0 && (
                          <div className="mt-2 p-3 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] text-xs text-[var(--ip-text-secondary)] text-center">
                            No customers found matching &quot;{customerSearchTerm}&quot;. You can{" "}
                            <button
                              type="button"
                              onClick={() => {
                                setCustomerMode("new");
                                setNewCustomerName(customerSearchTerm);
                              }}
                              className="text-[#833AB4] font-semibold underline"
                            >
                              create a new customer
                            </button>
                            .
                          </div>
                        )}
                      </div>
                    ) : (
                      /* Selected Customer Card */
                      <div className="space-y-4">
                        <div className="p-4 rounded-xl border border-[#833AB4]/25 bg-[var(--ip-lavender)]/40 flex items-start justify-between">
                          <div className="flex items-start space-x-3">
                            <div className="w-10 h-10 rounded-full bg-[#833AB4] text-white font-bold flex items-center justify-center text-sm shrink-0">
                              {selectedCustomer.name[0]?.toUpperCase()}
                            </div>
                            <div>
                              <div className="text-sm font-bold text-[var(--ip-text)]">
                                {selectedCustomer.name}
                              </div>
                              <div className="text-xs text-[var(--ip-text-secondary)] mt-1 flex flex-wrap gap-x-4 gap-y-1">
                                {selectedCustomer.phone && <span>Phone: {selectedCustomer.phone}</span>}
                                {selectedCustomer.email && <span>Email: {selectedCustomer.email}</span>}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCustomer(null);
                              setSelectedAddressId("");
                              setShowAddNewAddress(false);
                            }}
                            className="text-xs text-[var(--ip-text-secondary)] hover:text-rose-600 font-semibold transition"
                          >
                            Change Customer
                          </button>
                        </div>

                        {/* Customer Saved Addresses */}
                        <div className="space-y-3 pt-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                              Delivery Address Book
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowAddNewAddress(!showAddNewAddress)}
                              className="text-xs font-semibold text-[#833AB4] hover:text-blue-800 transition"
                            >
                              {showAddNewAddress ? "Choose from saved" : "+ Add new address"}
                            </button>
                          </div>

                          {!showAddNewAddress && selectedCustomer.addresses && selectedCustomer.addresses.length > 0 ? (
                            <div className="space-y-2">
                              {selectedCustomer.addresses.map((addr) => (
                                <label
                                  key={addr.id}
                                  className={`block p-3.5 rounded-lg border cursor-pointer transition ${
                                    selectedAddressId === addr.id
                                      ? "border-[#833AB4] bg-[var(--ip-lavender)]/50 ring-1 ring-blue-400"
                                      : "border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] hover:bg-[var(--ip-bg-secondary)]/70"
                                  }`}
                                >
                                  <div className="flex items-start space-x-3">
                                    <input
                                      type="radio"
                                      name="selectedAddress"
                                      value={addr.id}
                                      checked={selectedAddressId === addr.id}
                                      onChange={() => {
                                        setSelectedAddressId(addr.id);
                                        setNewFullName(addr.fullName);
                                        setNewPhone(addr.phone);
                                      }}
                                      className="mt-1 text-[#833AB4] focus:ring-[#833AB4]/20"
                                    />
                                    <div className="flex-1 text-xs">
                                      <div className="flex items-center space-x-2">
                                        <span className="font-bold text-[var(--ip-text)]">{addr.fullName}</span>
                                        <span className="text-[var(--ip-text-secondary)]">({addr.phone})</span>
                                        {addr.isDefault && (
                                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--ip-border)] text-[var(--ip-text-secondary)]">
                                            Default
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[var(--ip-text-secondary)] mt-1">
                                        {addr.addressLine1}
                                        {addr.addressLine2 ? `, ${addr.addressLine2}` : ""},{" "}
                                        {addr.city}, {addr.state} - {addr.pincode}
                                      </div>
                                    </div>
                                  </div>
                                </label>
                              ))}
                            </div>
                          ) : null}

                          {/* Address Form (when adding new or no saved addresses) */}
                          {(showAddNewAddress || !selectedCustomer.addresses?.length) && (
                            <div className="p-4 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-bg-secondary)]/60 space-y-3">
                              <div className="text-xs font-semibold text-[var(--ip-text-secondary)]">
                                New Delivery Address Details
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                                    Recipient Name *
                                  </label>
                                  <input
                                    type="text"
                                    value={newFullName}
                                    onChange={(e) => setNewFullName(e.target.value)}
                                    placeholder="Full Name"
                                    className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                                    Contact Phone *
                                  </label>
                                  <input
                                    type="tel"
                                    value={newPhone}
                                    onChange={(e) => setNewPhone(e.target.value)}
                                    placeholder="10-digit mobile number"
                                    className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                                  Address Line 1 *
                                </label>
                                <input
                                  type="text"
                                  value={newAddressLine1}
                                  onChange={(e) => setNewAddressLine1(e.target.value)}
                                  placeholder="Flat, House no., Building, Street"
                                  className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                                  Address Line 2 (Optional)
                                </label>
                                <input
                                  type="text"
                                  value={newAddressLine2}
                                  onChange={(e) => setNewAddressLine2(e.target.value)}
                                  placeholder="Apartment, Landmark, Area"
                                  className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                                />
                              </div>

                              <div className="grid grid-cols-3 gap-3">
                                <div>
                                  <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                                    City *
                                  </label>
                                  <input
                                    type="text"
                                    value={newCity}
                                    onChange={(e) => setNewCity(e.target.value)}
                                    placeholder="City"
                                    className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                                    State *
                                  </label>
                                  <input
                                    type="text"
                                    value={newState}
                                    onChange={(e) => setNewState(e.target.value)}
                                    placeholder="State"
                                    className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                                    Pincode *
                                  </label>
                                  <input
                                    type="text"
                                    value={newPincode}
                                    onChange={(e) => setNewPincode(e.target.value)}
                                    placeholder="6-digit PIN"
                                    className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                                  />
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Create New Customer Inline Form */
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                          Customer Name *
                        </label>
                        <input
                          type="text"
                          value={newCustomerName}
                          onChange={(e) => {
                            setNewCustomerName(e.target.value);
                            if (!newFullName) setNewFullName(e.target.value);
                          }}
                          placeholder="e.g. Rahul Verma"
                          className="w-full px-3 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                          Phone Number
                        </label>
                        <input
                          type="tel"
                          value={newCustomerPhone}
                          onChange={(e) => {
                            setNewCustomerPhone(e.target.value);
                            if (!newPhone) setNewPhone(e.target.value);
                          }}
                          placeholder="e.g. 9876543210"
                          className="w-full px-3 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                          Email (Optional)
                        </label>
                        <input
                          type="email"
                          value={newCustomerEmail}
                          onChange={(e) => setNewCustomerEmail(e.target.value)}
                          placeholder="rahul@example.com"
                          className="w-full px-3 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                        />
                      </div>
                    </div>

                    {/* Delivery Address fields for new customer */}
                    <div className="p-4 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-bg-secondary)]/60 space-y-3 mt-4">
                      <div className="text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider">
                        Delivery Address
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                            Recipient Name *
                          </label>
                          <input
                            type="text"
                            value={newFullName}
                            onChange={(e) => setNewFullName(e.target.value)}
                            placeholder="Full Name"
                            className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                            Contact Phone *
                          </label>
                          <input
                            type="tel"
                            value={newPhone}
                            onChange={(e) => setNewPhone(e.target.value)}
                            placeholder="10-digit mobile"
                            className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                          Address Line 1 *
                        </label>
                        <input
                          type="text"
                          value={newAddressLine1}
                          onChange={(e) => setNewAddressLine1(e.target.value)}
                          placeholder="House/Flat No., Street, Building"
                          className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                          Address Line 2 (Optional)
                        </label>
                        <input
                          type="text"
                          value={newAddressLine2}
                          onChange={(e) => setNewAddressLine2(e.target.value)}
                          placeholder="Landmark, Area, Sector"
                          className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                            City *
                          </label>
                          <input
                            type="text"
                            value={newCity}
                            onChange={(e) => setNewCity(e.target.value)}
                            placeholder="City"
                            className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                            State *
                          </label>
                          <input
                            type="text"
                            value={newState}
                            onChange={(e) => setNewState(e.target.value)}
                            placeholder="State"
                            className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                            Pincode *
                          </label>
                          <input
                            type="text"
                            value={newPincode}
                            onChange={(e) => setNewPincode(e.target.value)}
                            placeholder="6-digit PIN"
                            className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* SECTION 2: Product & Variant Selection */}
              <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs p-6">
                <div className="flex items-center space-x-2 mb-4 pb-3 border-b border-[var(--ip-divider)]">
                  <span className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-100 text-[#833AB4] text-xs font-bold">
                    2
                  </span>
                  <h2 className="text-base font-bold text-[var(--ip-text)]">
                    Product & Variant Selection
                  </h2>
                </div>

                <div className="space-y-4">
                  {/* Search Bar */}
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                      Search Active Catalogue
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={productSearchTerm}
                        onChange={(e) => setProductSearchTerm(e.target.value)}
                        placeholder="Search product name, SKU, or category..."
                        className="w-full px-3.5 py-2.5 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-sm text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:bg-[var(--ip-surface)] transition"
                      />
                      {searchingProducts && (
                        <div className="absolute right-3 top-3">
                          <svg className="animate-spin h-4 w-4 text-[#833AB4]" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                          </svg>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Product Cards Grid / Selector */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-72 overflow-y-auto p-1 border border-[var(--ip-border)] rounded-xl bg-[var(--ip-bg-secondary)]/40">
                    {productSearchResults.length === 0 && !searchingProducts && (
                      <div className="col-span-2 py-6 text-center text-xs text-[var(--ip-text-secondary)]">
                        No active products found.
                      </div>
                    )}
                    {productSearchResults.map((prod) => {
                      const isSelected = selectedProduct?.id === prod.id;
                      const activeVariants = prod.variants.filter((v) => v.isActive);
                      return (
                        <div
                          key={prod.id}
                          onClick={() => handleSelectProduct(prod)}
                          className={`p-3 rounded-lg border text-left cursor-pointer transition flex items-start space-x-3 ${
                            isSelected
                              ? "bg-[var(--ip-lavender)]/80 border-[#833AB4] ring-1 ring-blue-400"
                              : "bg-[var(--ip-surface)] border-[var(--ip-border)] hover:border-[var(--ip-border)] shadow-2xs"
                          }`}
                        >
                          <div className="w-12 h-12 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] overflow-hidden relative shrink-0">
                            {prod.images?.[0]?.imageUrl ? (
                              <Image
                                src={prod.images[0].imageUrl}
                                alt={prod.name}
                                fill
                                sizes="48px"
                                className="object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[var(--ip-text-muted)] text-xs">
                                
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-bold text-[var(--ip-text)] truncate">
                              {prod.name}
                            </div>
                            <div className="text-[11px] text-[var(--ip-text-secondary)] mt-0.5">
                              {activeVariants.length} active {activeVariants.length === 1 ? "variant" : "variants"}
                            </div>
                            <div className="text-xs font-semibold text-[var(--ip-text)] mt-1">
                              {activeVariants[0] ? formatOrderCurrency(activeVariants[0].price) : "—"}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Configure Selected Product details before adding to cart */}
                  {selectedProduct && (
                    <div className="p-4 rounded-xl border border-[#833AB4]/25 bg-[var(--ip-lavender)]/30 space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[var(--ip-text)]">
                          Selected: {selectedProduct.name}
                        </span>
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-blue-100 text-[#833AB4]">
                          Active Product
                        </span>
                      </div>

                      {/* Variant Selector */}
                      <div>
                        <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1.5">
                          Select Variant
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {selectedProduct.variants
                            .filter((v) => v.isActive)
                            .map((v) => {
                              const inv = v.inventory ?? selectedProduct.inventory?.find((i) => i.variantId === null);
                              const isMto = inv?.trackingMode === "MADE_TO_ORDER";
                              const avail = inv?.availableQuantity ?? 0;
                              const isChosen = selectedVariantId === v.id;
                              return (
                                <button
                                  key={v.id}
                                  type="button"
                                  onClick={() => setSelectedVariantId(v.id)}
                                  className={`p-2.5 rounded-lg border text-left transition ${
                                    isChosen
                                      ? "bg-[var(--ip-surface)] border-blue-600 ring-1 ring-[#833AB4]/20 shadow-xs"
                                      : "bg-[var(--ip-surface)]/60 border-[var(--ip-border)] hover:border-[var(--ip-border)]"
                                  }`}
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-[var(--ip-text)]">
                                      {v.variantName}
                                    </span>
                                    <span className="text-xs font-semibold text-[#833AB4]">
                                      {formatOrderCurrency(v.price)}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-[var(--ip-text-secondary)] mt-1 flex items-center justify-between">
                                    <span>SKU: {v.sku}</span>
                                    {isMto ? (
                                      <span className="text-purple-600 font-medium">Made to Order</span>
                                    ) : (
                                      <span
                                        className={
                                          avail > 0 ? "text-emerald-600 font-medium" : "text-rose-600 font-medium"
                                        }
                                      >
                                        {avail > 0 ? `${avail} in stock` : "Out of stock"}
                                      </span>
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                        </div>
                      </div>

                      {/* Quantity & Discount & Add Button */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                        <div>
                          <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                            Quantity
                          </label>
                          <div className="flex items-center">
                            <button
                              type="button"
                              onClick={() => setItemQuantity(Math.max(1, itemQuantity - 1))}
                              className="w-8 h-9 rounded-l-lg border border-r-0 border-[var(--ip-border)] bg-[var(--ip-surface)] text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] font-bold"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min={1}
                              value={itemQuantity}
                              onChange={(e) => setItemQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                              className="w-full h-9 border border-[var(--ip-border)] text-center text-xs font-semibold text-[var(--ip-text)] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setItemQuantity(itemQuantity + 1)}
                              className="w-8 h-9 rounded-r-lg border border-l-0 border-[var(--ip-border)] bg-[var(--ip-surface)] text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] font-bold"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                            Line Discount (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={itemDiscount || ""}
                            onChange={(e) => setItemDiscount(Math.max(0, parseFloat(e.target.value) || 0))}
                            placeholder="0.00"
                            className="w-full h-9 px-3 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                          />
                        </div>

                        <div>
                          <button
                            type="button"
                            onClick={handleAddToCart}
                            className="w-full h-9 px-4 bg-[#833AB4] hover:bg-[#712F9D] text-white font-semibold text-xs rounded-lg shadow-sm transition flex items-center justify-center space-x-1.5"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                            </svg>
                            <span>Add to Cart</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* SECTION 3: Order Notes & Initial Payment */}
              <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs p-6">
                <div className="flex items-center space-x-2 mb-4 pb-3 border-b border-[var(--ip-divider)]">
                  <span className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-100 text-[#833AB4] text-xs font-bold">
                    3
                  </span>
                  <h2 className="text-base font-bold text-[var(--ip-text)]">
                    Order Information & Upfront Payment
                  </h2>
                </div>

                <div className="space-y-4">
                  {/* Notes */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                        Customer Note (Visible to Buyer)
                      </label>
                      <textarea
                        rows={3}
                        value={customerNote}
                        onChange={(e) => setCustomerNote(e.target.value)}
                        placeholder="e.g. Please deliver after 5 PM / Gift packaging requested"
                        className="w-full px-3 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                        Internal Seller Memo (Private)
                      </label>
                      <textarea
                        rows={3}
                        value={internalNote}
                        onChange={(e) => setInternalNote(e.target.value)}
                        placeholder="Internal staff notes, supplier tracking, offline agreement details"
                        className="w-full px-3 py-2 bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                      />
                    </div>
                  </div>

                  {/* Payment Accordion / Checkbox */}
                  <div className="pt-4 border-t border-[var(--ip-divider)]">
                    <label className="flex items-center space-x-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={recordInitialPayment}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setRecordInitialPayment(checked);
                          if (checked && !paymentAmount && pricingSummary.totalAmount > 0) {
                            setPaymentAmount(pricingSummary.totalAmount.toFixed(2));
                          }
                        }}
                        className="w-4 h-4 text-[#833AB4] rounded border-[var(--ip-border)] focus:ring-[#833AB4]/20"
                      />
                      <span className="text-xs font-bold text-[var(--ip-text)]">
                        Record initial payment received upfront (Cash, UPI, Card, etc.)
                      </span>
                    </label>

                    {recordInitialPayment && (
                      <div className="mt-4 p-4 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-bg-secondary)]/70 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                              Payment Method *
                            </label>
                            <select
                              value={paymentMethod}
                              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                              className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                            >
                              <option value={PaymentMethod.CASH}>Cash</option>
                              <option value={PaymentMethod.UPI}>UPI (GPay / PhonePe / Paytm)</option>
                              <option value={PaymentMethod.BANK_TRANSFER}>Bank Transfer (NEFT/IMPS)</option>
                              <option value={PaymentMethod.CARD}>Credit / Debit Card</option>
                              <option value={PaymentMethod.COD}>Cash on Delivery (COD)</option>
                              <option value={PaymentMethod.OTHER}>Other</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                              Amount Received (₹) *
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              value={paymentAmount}
                              onChange={(e) => setPaymentAmount(e.target.value)}
                              placeholder={pricingSummary.totalAmount.toFixed(2)}
                              className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs font-semibold text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                              Transaction Reference / UTR
                            </label>
                            <input
                              type="text"
                              value={transactionReference}
                              onChange={(e) => setTransactionReference(e.target.value)}
                              placeholder="e.g. UPI-1234567890"
                              className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--ip-text-secondary)] mb-1">
                            Payment Note (Optional)
                          </label>
                          <input
                            type="text"
                            value={paymentNote}
                            onChange={(e) => setPaymentNote(e.target.value)}
                            placeholder="e.g. Received via personal QR / Advance 50% deposit"
                            className="w-full px-3 py-2 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg text-xs text-[var(--ip-text)] focus:outline-none focus:ring-1 focus:ring-[#833AB4]/20"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Sticky Cart Summary & Actions (5 cols) */}
            <div className="lg:col-span-5 xl:col-span-4">
              <div className="sticky top-6 bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] shadow-xs overflow-hidden">
                <div className="p-4 border-b border-[var(--ip-divider)] flex items-center justify-between bg-[var(--ip-bg-secondary)]/50">
                  <div className="flex items-center space-x-2">
                    <span className="text-sm font-bold text-[var(--ip-text)]">Order Cart</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-[#833AB4] font-semibold">
                      {cartItems.length} {cartItems.length === 1 ? "item" : "items"}
                    </span>
                  </div>
                  {calculatingPricing && (
                    <span className="text-[10px] text-[#833AB4] font-medium animate-pulse">
                      Calculating...
                    </span>
                  )}
                </div>

                {/* Items List */}
                <div className="p-4 divide-y divide-[var(--ip-divider)] max-h-72 overflow-y-auto">
                  {cartItems.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[var(--ip-text-muted)]">
                      Cart is empty. Select products from the left to begin.
                    </div>
                  ) : (
                    cartItems.map((item, idx) => (
                      <div key={`${item.variantId}-${idx}`} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start space-x-2.5 min-w-0">
                            <div className="w-10 h-10 rounded-md bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] overflow-hidden relative shrink-0">
                              {item.imageUrl ? (
                                <Image
                                  src={item.imageUrl}
                                  alt={item.productName}
                                  fill
                                  sizes="40px"
                                  className="object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[var(--ip-text-muted)] text-xs">
                                  
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[var(--ip-text)] truncate">
                                {item.productName}
                              </div>
                              <div className="text-[11px] text-[var(--ip-text-secondary)]">
                                {item.variantName} • {item.sku}
                              </div>
                              <div className="text-xs font-semibold text-[var(--ip-text)] mt-0.5">
                                {formatOrderCurrency(item.unitPrice)}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            className="text-[var(--ip-text-muted)] hover:text-rose-600 transition p-1"
                            title="Remove item"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>

                        {/* Quantity and Line Total */}
                        <div className="flex items-center justify-between mt-2 pt-1">
                          <div className="flex items-center space-x-1.5">
                            <button
                              type="button"
                              onClick={() => handleUpdateQuantity(idx, item.quantity - 1)}
                              className="w-6 h-6 rounded bg-[var(--ip-bg-secondary)] hover:bg-[var(--ip-border)] text-[var(--ip-text-secondary)] font-bold text-xs flex items-center justify-center"
                            >
                              -
                            </button>
                            <span className="text-xs font-semibold px-2 text-[var(--ip-text)]">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateQuantity(idx, item.quantity + 1)}
                              className="w-6 h-6 rounded bg-[var(--ip-bg-secondary)] hover:bg-[var(--ip-border)] text-[var(--ip-text-secondary)] font-bold text-xs flex items-center justify-center"
                            >
                              +
                            </button>
                          </div>

                          <div className="text-right">
                            <div className="text-xs font-bold text-[var(--ip-text)]">
                              {formatOrderCurrency(item.lineTotal)}
                            </div>
                            {item.discountAmount > 0 && (
                              <div className="text-[10px] text-emerald-600 font-medium">
                                -{formatOrderCurrency(item.discountAmount)} disc
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Stock Warning Badge */}
                        {item.hasStockWarning && (
                          <div className="mt-1 text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 flex items-center space-x-1">
                            
                            <span>Requested {item.quantity} exceeds available ({item.availableStock})</span>
                          </div>
                        )}
                        {item.isMadeToOrder && (
                          <div className="mt-1 text-[11px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200 flex items-center space-x-1">
                            
                            <span>Made to order (~{item.productionLeadTimeDays} days lead time)</span>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* Pricing Breakdown */}
                <div className="p-4 bg-[var(--ip-bg-secondary)] border-t border-[var(--ip-border)] space-y-3">
                  <div className="space-y-1.5 text-xs text-[var(--ip-text-secondary)]">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span className="font-semibold text-[var(--ip-text)]">
                        {formatOrderCurrency(pricingSummary.subtotal)}
                      </span>
                    </div>

                    {/* Order-level adjustments */}
                    <div className="flex items-center justify-between">
                      <span>Order Discount</span>
                      <div className="flex items-center space-x-1">
                        <span>- ₹</span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={orderDiscount || ""}
                          onChange={(e) => setOrderDiscount(Math.max(0, parseFloat(e.target.value) || 0))}
                          placeholder="0.00"
                          className="w-16 px-1.5 py-0.5 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded text-right text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span>Shipping Fee</span>
                      <div className="flex items-center space-x-1">
                        <span>+ ₹</span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={shippingAmount || ""}
                          onChange={(e) => setShippingAmount(Math.max(0, parseFloat(e.target.value) || 0))}
                          placeholder="0.00"
                          className="w-16 px-1.5 py-0.5 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded text-right text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span>Estimated Tax</span>
                      <div className="flex items-center space-x-1">
                        <span>+ ₹</span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={taxAmount || ""}
                          onChange={(e) => setTaxAmount(Math.max(0, parseFloat(e.target.value) || 0))}
                          placeholder="0.00"
                          className="w-16 px-1.5 py-0.5 bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded text-right text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Grand Total */}
                  <div className="pt-2 border-t border-[var(--ip-border)] flex justify-between items-baseline">
                    <span className="text-sm font-bold text-[var(--ip-text)]">Grand Total</span>
                    <span className="text-xl font-extrabold text-[#833AB4]">
                      {formatOrderCurrency(pricingSummary.totalAmount)}
                    </span>
                  </div>

                  {/* Upfront Payment Alert */}
                  {recordInitialPayment && (
                    <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex justify-between">
                      <span>Upfront Payment ({paymentMethod}):</span>
                      <span className="font-bold">
                        {formatOrderCurrency(paymentAmount || pricingSummary.totalAmount)}
                      </span>
                    </div>
                  )}

                  {/* Proceed Button */}
                  <button
                    type="button"
                    disabled={cartItems.length === 0 || isPending || submittingOrder}
                    onClick={handleOpenReview}
                    className="w-full mt-2 py-3 bg-[#833AB4] hover:bg-[#712F9D] disabled:bg-slate-300 text-white font-bold text-sm rounded-lg shadow-sm transition flex items-center justify-center space-x-2"
                  >
                    <span>Review & Confirm Order &rarr;</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* TASK 5: Explicit Review & Confirmation Modal */}
          {reviewModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
              <div className="bg-[var(--ip-surface)] rounded-2xl max-w-2xl w-full p-6 shadow-xl border border-[var(--ip-border)] space-y-6 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--ip-divider)]">
                  <div>
                    <h3 className="text-lg font-bold text-[var(--ip-text)]">
                      Review Order Details
                    </h3>
                    <p className="text-xs text-[var(--ip-text-secondary)] mt-0.5">
                      Verify all information before creating the order.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReviewModalOpen(false)}
                    className="text-[var(--ip-text-muted)] hover:text-[var(--ip-text-secondary)] p-1"
                  >
                    ×
                  </button>
                </div>

                {/* Modal Error */}
                {actionError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg font-medium">
                    {actionError}
                  </div>
                )}

                {/* Section A: Customer & Delivery */}
                <div className="space-y-2 text-xs">
                  <span className="font-bold uppercase tracking-wider text-[var(--ip-text-secondary)]">
                    Recipient & Delivery Address
                  </span>
                  <div className="p-3 bg-[var(--ip-bg-secondary)] rounded-lg border border-[var(--ip-border)] text-[var(--ip-text-secondary)]">
                    {getReviewAddressSummary()}
                  </div>
                </div>

                {/* Section B: Order Items Summary */}
                <div className="space-y-2 text-xs">
                  <span className="font-bold uppercase tracking-wider text-[var(--ip-text-secondary)]">
                    Items ({cartItems.length})
                  </span>
                  <div className="border border-[var(--ip-border)] rounded-lg overflow-hidden divide-y divide-[var(--ip-divider)]">
                    {cartItems.map((it, idx) => (
                      <div key={idx} className="p-2.5 flex items-center justify-between">
                        <div>
                          <span className="font-bold text-[var(--ip-text)]">{it.productName}</span>
                          <span className="text-[var(--ip-text-secondary)]"> ({it.variantName})</span>
                          <span className="text-[var(--ip-text-muted)]"> × {it.quantity}</span>
                        </div>
                        <span className="font-semibold text-[var(--ip-text)]">
                          {formatOrderCurrency(it.lineTotal)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Section C: Financials */}
                <div className="space-y-1.5 text-xs border-t border-[var(--ip-divider)] pt-3">
                  <div className="flex justify-between text-[var(--ip-text-secondary)]">
                    <span>Subtotal:</span>
                    <span>{formatOrderCurrency(pricingSummary.subtotal)}</span>
                  </div>
                  {pricingSummary.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-600">
                      <span>Total Discounts:</span>
                      <span>-{formatOrderCurrency(pricingSummary.discountAmount)}</span>
                    </div>
                  )}
                  {pricingSummary.shippingAmount > 0 && (
                    <div className="flex justify-between text-[var(--ip-text-secondary)]">
                      <span>Shipping Fee:</span>
                      <span>+{formatOrderCurrency(pricingSummary.shippingAmount)}</span>
                    </div>
                  )}
                  {pricingSummary.taxAmount > 0 && (
                    <div className="flex justify-between text-[var(--ip-text-secondary)]">
                      <span>Tax Amount:</span>
                      <span>+{formatOrderCurrency(pricingSummary.taxAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-bold text-[var(--ip-text)] pt-1 border-t border-[var(--ip-border)]">
                    <span>Grand Total:</span>
                    <span className="text-[#833AB4]">
                      {formatOrderCurrency(pricingSummary.totalAmount)}
                    </span>
                  </div>
                </div>

                {/* Section D: Payment Preview */}
                {recordInitialPayment && (
                  <div className="p-3 bg-[var(--ip-lavender)] border border-[#833AB4]/25 rounded-lg text-xs space-y-1">
                    <div className="font-bold text-blue-900">
                      Upfront Payment: {paymentMethod}
                    </div>
                    <div className="text-[#833AB4]">
                      Amount: {formatOrderCurrency(paymentAmount || pricingSummary.totalAmount)}
                      {transactionReference && ` (Ref: ${transactionReference})`}
                    </div>
                  </div>
                )}

                {/* Section E: Inventory Reservation Notice */}
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
                  <div className="font-bold flex items-center space-x-1">
                    <span></span>
                    <span>Inventory Reservation Policy</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-amber-700">
                    Creating as <strong>Draft</strong> keeps the order open for editing without holding physical inventory.
                    Creating as <strong>Pending Approval</strong> reserves tracked items for 15 minutes.
                  </p>
                </div>

                {/* Actions: Draft vs Pending Approval */}
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-3 border-t border-[var(--ip-divider)]">
                  <button
                    type="button"
                    disabled={submittingOrder}
                    onClick={() => setReviewModalOpen(false)}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-lg border border-[var(--ip-border)] text-xs font-semibold text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] transition"
                  >
                    Back to Edit
                  </button>

                  <button
                    type="button"
                    disabled={submittingOrder}
                    onClick={() => handleConfirmOrder(OrderStatus.DRAFT)}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold shadow-xs transition"
                  >
                    {submittingOrder ? "Saving..." : "Save as Draft"}
                  </button>

                  <button
                    type="button"
                    disabled={submittingOrder}
                    onClick={() => handleConfirmOrder(OrderStatus.PENDING_APPROVAL)}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-lg bg-[#833AB4] hover:bg-[#712F9D] text-white text-xs font-bold shadow-xs transition"
                  >
                    {submittingOrder ? "Creating..." : "Confirm & Create Order"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

