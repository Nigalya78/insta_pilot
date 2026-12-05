export type OrderStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "PROCESSING"
  | "READY_TO_SHIP"
  | "SHIPPED"
  | "DELIVERED"
  | "REJECTED"
  | "CANCELLED";

export type PaymentStatus =
  | "UNPAID"
  | "PARTIALLY_PAID"
  | "PAID"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED";

export type PaymentMethod =
  | "CASH"
  | "UPI"
  | "BANK_TRANSFER"
  | "CARD"
  | "COD"
  | "OTHER";

export interface DeliveryAddressSnapshot {
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  state: string;
  country?: string;
  pincode: string;
}

export interface OrderItemSnapshot {
  id: string;
  productId?: string | null;
  variantId?: string | null;
  productNameSnapshot: string;
  variantNameSnapshot?: string | null;
  skuSnapshot: string;
  quantity: number;
  unitPrice: string;
  discountAmount?: string;
  lineTotal: string;
}

export interface OrderStatusHistoryItem {
  id: string;
  fromStatus?: OrderStatus | null;
  toStatus: OrderStatus;
  reason?: string | null;
  note?: string | null;
  changedByName?: string | null;
  source?: string | null;
  createdAt: string;
}

export interface OrderPaymentItem {
  id: string;
  amount: string;
  paymentMethod: PaymentMethod | string;
  status: string;
  transactionReference?: string | null;
  note?: string | null;
  paidAt?: string | null;
  createdAt: string;
  refunds?: Array<{
    id: string;
    amount: string;
    reason: string;
    status: string;
    refundReference?: string | null;
    createdAt: string;
  }>;
}

export interface OrderShipmentItem {
  id: string;
  provider?: string | null;
  courierName?: string | null;
  status: string;
  awbNumber?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  labelUrl?: string | null;
  pickupScheduledAt?: string | null;
}

export interface OrderListItem {
  id: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  source: string;
  currency: string;
  subtotal: string;
  discountAmount: string;
  shippingAmount: string;
  taxAmount: string;
  totalAmount: string;
  createdAt: string;
  updatedAt: string;
  conversationId?: string | null;
  customer: {
    id: string;
    name: string;
    phone?: string | null;
    email?: string | null;
    instagramUsername?: string | null;
  } | null;
  items: OrderItemSnapshot[];
  shipments?: OrderShipmentItem[];
}

export interface OrderDetailItem extends OrderListItem {
  customerNote?: string | null;
  internalNote?: string | null;
  deliveryAddressSnapshot?: DeliveryAddressSnapshot | null;
  shippingAddressSnapshot?: DeliveryAddressSnapshot | null;
  statusHistory?: OrderStatusHistoryItem[];
  payments?: OrderPaymentItem[];
  paidAmount?: string;
  outstandingAmount?: string;
  refundedAmount?: string;
}

export interface ListOrdersResponse {
  orders: OrderListItem[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface OrderPaymentsResponse {
  orderId: string;
  totalAmount: string;
  paidAmount: string;
  refundedAmount?: string;
  outstandingAmount: string;
  paymentStatus: PaymentStatus;
  payments: OrderPaymentItem[];
}

export interface OrderPricingPreviewResponse {
  subtotal: string;
  discountAmount: string;
  shippingAmount: string;
  taxAmount: string;
  totalAmount: string;
  items: Array<{
    productName: string;
    variantName?: string | null;
    quantity: number;
    unitPrice: string;
    lineTotal: string;
  }>;
}
