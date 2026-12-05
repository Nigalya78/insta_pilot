/**
 * InstaPilot Mobile Application Type Definitions
 */

export interface MobileUser {
  id: string;
  name: string;
  email: string;
  image?: string | null;
}

export interface WorkspaceSummary {
  id: string;
  slug: string;
  name: string;
  category: string;
  role: string;
  onboardingCompleted: boolean;
  instagramConnected: boolean;
  instagramUsername?: string | null;
}

export interface DashboardMetrics {
  totalOrders: number;
  pendingOrders: number;
  totalRevenue: string;
  unreadConversations: number;
  lowStockAlerts: number;
  aiAutomationsCount: number;
}

export interface RecentOrderSummary {
  id: string;
  orderNumber: string;
  customerName: string;
  totalAmount: string;
  orderStatus: string;
  paymentStatus: string;
  createdAt: string;
  itemsPreview: string;
}

export interface DashboardSummaryResponse {
  workspace: {
    id: string;
    name: string;
    slug: string;
    category: string;
  };
  instagramAccount: {
    id: string;
    username: string;
    displayName?: string | null;
  } | null;
  metrics: DashboardMetrics;
  recentOrders: RecentOrderSummary[];
}

export interface CustomerOrderSummary {
  id: string;
  orderNumber: string;
  totalAmount: string;
  orderStatus: string;
  paymentStatus: string;
  createdAt: string;
}

export interface MobileConversation {
  id: string;
  participantId: string;
  participantUsername: string | null;
  participantName: string | null;
  status: "OPEN" | "PENDING" | "RESOLVED" | "ARCHIVED";
  controlMode: "AI_ACTIVE" | "HUMAN_ACTIVE" | "PAUSED";
  isAiEnabled?: boolean;
  assignedUserId: string | null;
  assignedUser?: {
    id: string;
    name: string;
    email: string;
  } | null;
  detectedLanguage?: string | null;
  languageConfidence?: number | null;
  lastMessageAt: string;
  unreadCount: number;
  instagramAccount: {
    id?: string;
    username: string;
    displayName: string | null;
    status?: string;
  };
  customer: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    notes?: string | null;
    orders?: CustomerOrderSummary[];
  } | null;
  lastMessage?: {
    content: string | null;
    direction: "INBOUND" | "OUTBOUND";
    messageType?: string;
    createdAt: string;
  } | null;
}

export interface MobileMessage {
  id: string;
  direction: "INBOUND" | "OUTBOUND";
  messageType: string;
  content: string | null;
  mediaUrl?: string | null;
  status?: "PENDING" | "SENT" | "DELIVERED" | "READ" | "FAILED";
  createdAt: string;
  senderType?: "CUSTOMER" | "AGENT" | "BOT";
  isAiGenerated?: boolean;
}

export interface MobileProduct {
  id: string;
  name: string;
  description?: string | null;
  sku: string;
  basePrice: string;
  isActive: boolean;
  variantsCount: number;
  physicalStock: number;
  availableStock: number;
  images: Array<{ id: string; url: string }>;
  variants?: Array<{
    id: string;
    name?: string;
    title?: string;
    sku: string;
    price?: string;
    stock?: number;
  }>;
}

export interface MobileOrder {
  id: string;
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  totalAmount: string;
  createdAt: string;
  customer: {
    id: string;
    name: string;
    phone?: string | null;
    email?: string | null;
  } | null;
  items: Array<{
    id: string;
    productNameSnapshot: string;
    quantity: number;
    unitPrice: string;
    lineTotal: string;
  }>;
}

export interface MobileInventoryItem {
  id: string;
  sku: string;
  productName: string;
  variantName?: string | null;
  physicalStock: number;
  reservedStock: number;
  availableStock: number;
  onHandQuantity?: number;
  reservedQuantity?: number;
  availableQuantity?: number;
  lowStockThreshold: number;
  isLowStock: boolean;
}

export interface MobileCustomer {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  instagramUsername?: string | null;
  ordersCount: number;
  totalSpent: string;
  createdAt: string;
}

