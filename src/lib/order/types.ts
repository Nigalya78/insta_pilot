import {
  OrderSource,
  OrderStatus,
  PaymentStatus,
  Prisma,
} from "@prisma/client";

export { OrderSource, OrderStatus, PaymentStatus };

export interface DeliveryAddressSnapshot {
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  state: string;
  country: string;
  pincode: string;
}

export interface CalculatedOrderItemTotal {
  unitPrice: Prisma.Decimal;
  quantity: number;
  discountAmount: Prisma.Decimal;
  lineTotal: Prisma.Decimal;
}

export interface CalculatedOrderTotals {
  subtotal: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  shippingAmount: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
  items: CalculatedOrderItemTotal[];
}

export interface OrderSummaryStatistics {
  totalOrders: number;
  totalRevenue: Prisma.Decimal;
  pendingApprovalCount: number;
  processingCount: number;
  readyToShipCount: number;
  shippedCount: number;
  deliveredCount: number;
  cancelledCount: number;
  unpaidCount: number;
  paidCount: number;
  byStatus: Record<OrderStatus, number>;
  byPaymentStatus: Record<PaymentStatus, number>;
  bySource: Record<OrderSource, number>;
  recentOrdersCount24h: number;
}

