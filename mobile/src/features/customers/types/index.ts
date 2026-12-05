import { OrderStatus, PaymentStatus } from "../../orders/types";

export interface CustomerAddressItem {
  id: string;
  label?: string | null;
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

export interface CustomerListItem {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  instagramUsername?: string | null;
  notes?: string | null;
  ordersCount?: number;
  _count?: { orders: number };
  totalSpent?: string;
  lastOrderAt?: string | null;
  createdAt: string;
}

export interface CustomerOrderSummaryItem {
  id: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  totalAmount: string;
  createdAt: string;
}

export interface CustomerDetailItem extends CustomerListItem {
  addresses?: CustomerAddressItem[];
  orders?: CustomerOrderSummaryItem[];
  conversations?: Array<{ id: string; status: string }>;
}

export interface ListCustomersResponse {
  customers: CustomerListItem[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
