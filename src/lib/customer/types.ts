import { Prisma } from "@prisma/client";

export interface CustomerMetrics {
  totalOrders: number;
  totalSpent: Prisma.Decimal | number;
  lastOrderDate: Date | null;
  averageOrderValue: Prisma.Decimal | number;
}

export interface CustomerWithMetrics {
  id: string;
  tenantId: string;
  name: string;
  email: string | null;
  phone: string | null;
  createdAt: Date;
  updatedAt: Date;
  addressesCount?: number;
  ordersCount?: number;
  metrics: CustomerMetrics;
  defaultAddress?: {
    id: string;
    fullName: string;
    phone: string;
    addressLine1: string;
    addressLine2: string | null;
    city: string;
    state: string;
    country: string;
    pincode: string;
  } | null;
}

export interface CustomerDuplicateCheckResult {
  hasDuplicate: boolean;
  isAmbiguous: boolean;
  ambiguityReason?: string;
  exactMatchCustomer?: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
  } | null;
  conflictingCustomers?: Array<{
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    matchType: "phone" | "email";
  }>;
}

export interface CustomerListResult {
  customers: CustomerWithMetrics[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
  };
  summary: {
    totalCustomers: number;
    activeCustomersWithOrders: number;
    totalRevenue: string;
  };
}

