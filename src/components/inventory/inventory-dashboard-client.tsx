"use client";

import { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { type WorkspaceOption } from "@/components/tenant/workspace-switcher";
import { calculateEstimatedDates, formatDateInTimezone } from "@/lib/inventory/made-to-order";

export interface InventoryItemData {
  id: string;
  tenantId: string;
  productId: string;
  variantId: string | null;
  trackingMode: "TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED";
  physicalQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  lowStockThreshold: number | null;
  allowBackorders: boolean;
  productionDurationDays?: number | null;
  preparationBufferDays?: number | null;
  weekendsCountAsWorkingDays?: boolean | null;
  requiresManualApproval?: boolean | null;
  isAcceptingOrders?: boolean | null;
  productionNotes?: string | null;
  createdAt: string;
  updatedAt: string;
  product: {
    id: string;
    name: string;
    slug: string;
    category: string;
    status: string;
    images?: { imageUrl: string }[];
  };
  variant: {
    id: string;
    sku: string;
    variantName: string;
    price: string | number;
    isActive: boolean;
    images?: { imageUrl: string }[];
  } | null;
}

export interface InventorySummaryData {
  totalTrackedItems: number;
  totalPhysicalStock: number;
  totalReservedStock: number;
  totalAvailableStock: number;
  lowStockCount: number;
  outOfStockCount: number;
  byTrackingMode: {
    TRACK_QUANTITY: number;
    MADE_TO_ORDER: number;
    NOT_TRACKED: number;
  };
}

export interface InventoryMovementData {
  id: string;
  inventoryId?: string;
  movementType: string;
  quantity: number;
  previousQuantity: number;
  newQuantity: number;
  referenceType: string | null;
  referenceId: string | null;
  note: string | null;
  performedBy: string | null;
  createdAt: string;
  inventory?: {
    id: string;
    productId: string;
    variantId: string | null;
    trackingMode: string;
    product: {
      id: string;
      name: string;
      slug: string;
      category: string;
    };
    variant: {
      id: string;
      sku: string;
      variantName: string;
    } | null;
  };
  performer?: {
    id: string;
    name: string;
    email: string | null;
  } | null;
}

export interface InventoryAlertData {
  id: string;
  tenantId: string;
  inventoryId: string;
  alertType: "LOW_STOCK" | "OUT_OF_STOCK";
  message: string;
  status: "ACTIVE" | "ACKNOWLEDGED" | "RESOLVED";
  createdAt: string;
  resolvedAt: string | null;
  inventory: {
    id: string;
    trackingMode: string;
    physicalQuantity: number;
    reservedQuantity: number;
    availableQuantity: number;
    lowStockThreshold: number | null;
    product: {
      id: string;
      name: string;
      slug: string;
      category: string;
      imageUrl: string | null;
    };
    variant: {
      id: string;
      sku: string;
      variantName: string;
      price: number;
    } | null;
  };
}

interface InventoryDashboardClientProps {
  workspaces: WorkspaceOption[];
  currentSlug: string;
  user: {
    name?: string | null;
    email?: string | null;
  };
}

export function InventoryDashboardClient({
  workspaces,
  currentSlug,
  user,
}: InventoryDashboardClientProps) {
  const router = useRouter();
  const [activeSlug, setActiveSlug] = useState(currentSlug);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Active View Tab: 'stock' (Inventory table) vs 'movements' (Movement History Ledger) vs 'alerts' (Low-stock Alerts)
  const [activeTab, setActiveTab] = useState<"stock" | "movements" | "alerts">("stock");

  // Filter & Search states (Stock tab)
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [category, setCategory] = useState("");
  const [trackingMode, setTrackingMode] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [outOfStockOnly, setOutOfStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState("updatedAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Pagination states (Stock tab)
  const [page, setPage] = useState(1);
  const limit = 15;

  // Data States
  const [inventoryItems, setInventoryItems] = useState<InventoryItemData[]>([]);
  const [summary, setSummary] = useState<InventorySummaryData | null>(null);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Movement History View states (Movements tab)
  const [workspaceMovements, setWorkspaceMovements] = useState<InventoryMovementData[]>([]);
  const [loadingWorkspaceMovements, setLoadingWorkspaceMovements] = useState(false);
  const [movementPage, setMovementPage] = useState(1);
  const [movementPagination, setMovementPagination] = useState({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [movementProductFilter, setMovementProductFilter] = useState("");
  const [movementVariantFilter, setMovementVariantFilter] = useState("");
  const [movementTypeFilter, setMovementTypeFilter] = useState("");
  const [movementStartDate, setMovementStartDate] = useState("");
  const [movementEndDate, setMovementEndDate] = useState("");

  // Low-Stock Alerts states (Alerts tab)
  const [alerts, setAlerts] = useState<InventoryAlertData[]>([]);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertStatusFilter, setAlertStatusFilter] = useState<string>("ACTIVE");
  const [alertTypeFilter, setAlertTypeFilter] = useState<string>("");
  const [alertCounts, setAlertCounts] = useState({ totalActive: 0, lowStockActive: 0, outOfStockActive: 0 });
  const [alertPage, setAlertPage] = useState(1);
  const [alertPagination, setAlertPagination] = useState({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [isSweepingAlerts, setIsSweepingAlerts] = useState(false);

  // Modals & Action States
  // Comprehensive Manual Stock Adjustment Modal
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [selectedInventoryId, setSelectedInventoryId] = useState<string>("");
  const [adjustType, setAdjustType] = useState<"ADD" | "REMOVE" | "CORRECTION" | "DAMAGED" | "RETURN">("ADD");
  const [adjustQuantity, setAdjustQuantity] = useState<number>(1);
  const [adjustReason, setAdjustReason] = useState<string>("");
  const [adjustReference, setAdjustReference] = useState<string>("");
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [isSubmittingAdjust, setIsSubmittingAdjust] = useState(false);

  // Configure Inventory Settings Modal
  const [configuringItem, setConfiguringItem] = useState<InventoryItemData | null>(null);
  const [configTrackingMode, setConfigTrackingMode] = useState<"TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED">("TRACK_QUANTITY");
  const [configThreshold, setConfigThreshold] = useState<number>(5);
  const [configBackorders, setConfigBackorders] = useState<boolean>(false);
  const [configMtoDuration, setConfigMtoDuration] = useState<number>(3);
  const [configMtoBuffer, setConfigMtoBuffer] = useState<number>(0);
  const [configMtoWeekends, setConfigMtoWeekends] = useState<boolean>(false);
  const [configMtoApproval, setConfigMtoApproval] = useState<boolean>(false);
  const [configMtoAccepting, setConfigMtoAccepting] = useState<boolean>(true);
  const [configMtoNotes, setConfigMtoNotes] = useState<string>("");
  const [isSubmittingConfig, setIsSubmittingConfig] = useState(false);

  // Computed Live Made-to-Order Estimate for Configuration Modal
  const modalMtoEstimate = useMemo(() => {
    if (configTrackingMode !== "MADE_TO_ORDER") return null;
    try {
      return calculateEstimatedDates({
        startDate: new Date(),
        productionDurationDays: Math.max(1, configMtoDuration || 1),
        preparationBufferDays: Math.max(0, configMtoBuffer || 0),
        weekendsCountAsWorkingDays: configMtoWeekends,
        requiresManualApproval: configMtoApproval,
        isAcceptingOrders: configMtoAccepting,
      });
    } catch {
      return null;
    }
  }, [configTrackingMode, configMtoDuration, configMtoBuffer, configMtoWeekends, configMtoApproval, configMtoAccepting]);

  // Item Movement History Modal (Modal 3)
  const [historyItem, setHistoryItem] = useState<InventoryItemData | null>(null);
  const [movements, setMovements] = useState<InventoryMovementData[]>([]);
  const [loadingMovements, setLoadingMovements] = useState(false);

  // Toast Banner
  const [toast, setToast] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const activeWorkspace =
    workspaces.find((w) => w.slug === activeSlug) || workspaces[0];

  // Debounce search input
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);

  // Handle Workspace Switch
  const handleWorkspaceChange = (newSlug: string) => {
    setActiveSlug(newSlug);
    setPage(1);
    router.push(`/dashboard/inventory?workspace=${encodeURIComponent(newSlug)}`);
  };

  // Fetch KPI Summary Stats
  useEffect(() => {
    let ignore = false;

    async function loadSummary() {
      if (!activeSlug) return;
      setSummaryLoading(true);

      try {
        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(activeSlug)}/inventory/summary`,
          { method: "GET", cache: "no-store" }
        );

        if (!res.ok) throw new Error("Failed to load inventory summary");
        const data = await res.json();
        if (!ignore) {
          setSummary(data);
        }
      } catch (err) {
        console.error("Error fetching inventory summary:", err);
      } finally {
        if (!ignore) setSummaryLoading(false);
      }
    }

    loadSummary();
    return () => {
      ignore = true;
    };
  }, [activeSlug, refreshKey]);

  // Fetch Inventory Listing Table Data
  useEffect(() => {
    let ignore = false;

    async function loadInventory() {
      if (!activeSlug) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams();
        params.set("page", page.toString());
        params.set("limit", limit.toString());

        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
        if (category) params.set("category", category);
        if (trackingMode) params.set("trackingMode", trackingMode);
        if (lowStockOnly) params.set("lowStock", "true");
        if (outOfStockOnly) params.set("outOfStock", "true");
        if (sortBy) params.set("sortBy", sortBy);
        if (sortOrder) params.set("sortOrder", sortOrder);

        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(activeSlug)}/inventory?${params.toString()}`,
          { method: "GET", cache: "no-store" }
        );

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `HTTP error ${res.status}`);
        }

        const data = await res.json();
        if (!ignore) {
          setInventoryItems(data.items || []);
          setPagination(
            data.pagination || {
              total: (data.items || []).length,
              page: 1,
              limit,
              totalPages: 1,
            }
          );
        }
      } catch (err) {
        console.error("Error fetching inventory items:", err);
        if (!ignore) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load inventory records. Please check your workspace connection."
          );
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadInventory();
    return () => {
      ignore = true;
    };
  }, [
    activeSlug,
    page,
    limit,
    debouncedSearch,
    category,
    trackingMode,
    lowStockOnly,
    outOfStockOnly,
    sortBy,
    sortOrder,
    refreshKey,
  ]);

  // Unique Products & Variants for Dropdown Selectors
  const uniqueProducts = useMemo(() => {
    const map = new Map<string, string>();
    inventoryItems.forEach((item) => {
      if (item.product?.id) {
        map.set(item.product.id, item.product.name);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [inventoryItems]);

  const uniqueVariants = useMemo(() => {
    const list: Array<{ id: string; name: string; productId: string }> = [];
    inventoryItems.forEach((item) => {
      if (item.variant) {
        list.push({
          id: item.variant.id,
          name: `${item.variant.variantName} (${item.variant.sku})`,
          productId: item.productId,
        });
      }
    });
    return list;
  }, [inventoryItems]);

  // Fetch Workspace Movements Ledger when on Movements Tab
  useEffect(() => {
    let ignore = false;

    async function loadWorkspaceMovements() {
      if (activeTab !== "movements" || !activeSlug) return;
      setLoadingWorkspaceMovements(true);

      try {
        const params = new URLSearchParams();
        params.set("page", movementPage.toString());
        params.set("limit", "20");
        if (movementProductFilter) params.set("productId", movementProductFilter);
        if (movementVariantFilter) params.set("variantId", movementVariantFilter);
        if (movementTypeFilter) params.set("movementType", movementTypeFilter);
        if (movementStartDate) params.set("startDate", movementStartDate);
        if (movementEndDate) params.set("endDate", movementEndDate);

        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(activeSlug)}/inventory/movements?${params.toString()}`,
          { method: "GET", cache: "no-store" }
        );

        if (!res.ok) throw new Error("Failed to load workspace movement ledger");
        const data = await res.json();
        if (!ignore) {
          setWorkspaceMovements(data.movements || []);
          setMovementPagination(
            data.pagination || {
              total: (data.movements || []).length,
              page: movementPage,
              limit: 20,
              totalPages: 1,
            }
          );
        }
      } catch (err) {
        console.error("Workspace movements fetch error:", err);
      } finally {
        if (!ignore) setLoadingWorkspaceMovements(false);
      }
    }

    loadWorkspaceMovements();
    return () => {
      ignore = true;
    };
  }, [
    activeTab,
    activeSlug,
    movementPage,
    movementProductFilter,
    movementVariantFilter,
    movementTypeFilter,
    movementStartDate,
    movementEndDate,
    refreshKey,
  ]);

  // Fetch Low-Stock & Out-of-Stock Alerts
  useEffect(() => {
    let ignore = false;

    async function loadAlerts() {
      if (!activeSlug) return;
      setAlertsLoading(true);

      try {
        const params = new URLSearchParams();
        params.set("page", alertPage.toString());
        params.set("limit", "20");
        if (alertStatusFilter && alertStatusFilter !== "ALL") {
          params.set("status", alertStatusFilter);
        }
        if (alertTypeFilter && alertTypeFilter !== "ALL") {
          params.set("alertType", alertTypeFilter);
        }

        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(activeSlug)}/inventory/alerts?${params.toString()}`,
          { method: "GET", cache: "no-store" }
        );

        if (!res.ok) throw new Error("Failed to load inventory alerts");
        const data = await res.json();
        if (!ignore) {
          setAlerts(data.items || []);
          setAlertPagination(
            data.pagination || {
              total: (data.items || []).length,
              page: alertPage,
              limit: 20,
              totalPages: 1,
            }
          );
          if (data.counts) {
            setAlertCounts(data.counts);
          }
        }
      } catch (err) {
        console.error("Alerts fetch error:", err);
      } finally {
        if (!ignore) setAlertsLoading(false);
      }
    }

    loadAlerts();
    return () => {
      ignore = true;
    };
  }, [
    activeSlug,
    alertPage,
    alertStatusFilter,
    alertTypeFilter,
    refreshKey,
    activeTab,
  ]);

  // Selected item for manual adjustment modal (supports items from both inventory table and alerts table)
  const selectedAdjustItem = useMemo(() => {
    const fromList = inventoryItems.find((i) => i.id === selectedInventoryId);
    if (fromList) return fromList;

    const fromAlert = alerts.find((a) => a.inventory.id === selectedInventoryId);
    if (fromAlert) {
      return {
        id: fromAlert.inventory.id,
        tenantId: fromAlert.tenantId,
        productId: fromAlert.inventory.product.id,
        variantId: fromAlert.inventory.variant?.id ?? null,
        trackingMode: fromAlert.inventory.trackingMode as "TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED",
        physicalQuantity: fromAlert.inventory.physicalQuantity,
        reservedQuantity: fromAlert.inventory.reservedQuantity,
        availableQuantity: fromAlert.inventory.availableQuantity,
        lowStockThreshold: fromAlert.inventory.lowStockThreshold,
        allowBackorders: false,
        createdAt: fromAlert.createdAt,
        updatedAt: fromAlert.createdAt,
        product: {
          id: fromAlert.inventory.product.id,
          name: fromAlert.inventory.product.name,
          slug: fromAlert.inventory.product.slug,
          category: fromAlert.inventory.product.category,
          status: "ACTIVE",
          images: fromAlert.inventory.product.imageUrl ? [{ imageUrl: fromAlert.inventory.product.imageUrl }] : [],
        },
        variant: fromAlert.inventory.variant
          ? {
              id: fromAlert.inventory.variant.id,
              sku: fromAlert.inventory.variant.sku,
              variantName: fromAlert.inventory.variant.variantName,
              price: fromAlert.inventory.variant.price,
              isActive: true,
            }
          : null,
      };
    }

    return null;
  }, [inventoryItems, selectedInventoryId, alerts]);

  // Computed stock preview for adjustment modal
  const currentPhysical = selectedAdjustItem ? selectedAdjustItem.physicalQuantity : 0;
  const reservedStock = selectedAdjustItem ? selectedAdjustItem.reservedQuantity : 0;

  const { computedNewPhysical, computedDelta } = useMemo(() => {
    let delta = 0;
    let newPhysical = currentPhysical;

    if (adjustType === "ADD" || adjustType === "RETURN") {
      delta = Math.max(0, adjustQuantity);
      newPhysical = currentPhysical + delta;
    } else if (adjustType === "REMOVE" || adjustType === "DAMAGED") {
      delta = -Math.max(0, adjustQuantity);
      newPhysical = currentPhysical + delta;
    } else if (adjustType === "CORRECTION") {
      newPhysical = Math.max(0, adjustQuantity);
      delta = newPhysical - currentPhysical;
    }

    return { computedNewPhysical: newPhysical, computedDelta: delta };
  }, [adjustType, adjustQuantity, currentPhysical]);

  // Open Quick Stock Adjust Modal for a specific row
  const handleOpenAdjust = (item: InventoryItemData) => {
    setSelectedInventoryId(item.id);
    setAdjustType("ADD");
    setAdjustQuantity(1);
    setAdjustReason("");
    setAdjustReference("");
    setAdjustError(null);
    setAdjustModalOpen(true);
  };

  // Open Quick Stock Adjust Modal for an alert item
  const handleOpenAdjustFromAlert = (alert: InventoryAlertData) => {
    setSelectedInventoryId(alert.inventory.id);
    setAdjustType("ADD");
    setAdjustQuantity(1);
    setAdjustReason(`Restocking item in response to ${alert.alertType.replace(/_/g, " ")} alert`);
    setAdjustReference(`ALERT-${alert.id.substring(0, 8)}`);
    setAdjustError(null);
    setAdjustModalOpen(true);
  };

  // Acknowledge an active alert
  const handleAcknowledgeAlert = async (alertId: string) => {
    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(activeSlug)}/inventory/alerts/${encodeURIComponent(alertId)}/acknowledge`,
        { method: "POST" }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to acknowledge alert");
      }
      setToast({ type: "success", message: "Alert marked as acknowledged." });
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Error acknowledging alert",
      });
    }
  };

  // Resolve an alert
  const handleResolveAlert = async (alertId: string) => {
    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(activeSlug)}/inventory/alerts/${encodeURIComponent(alertId)}/resolve`,
        { method: "POST" }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to resolve alert");
      }
      setToast({ type: "success", message: "Alert resolved." });
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Error resolving alert",
      });
    }
  };

  // Trigger workspace-wide alert evaluation sweep
  const handleTriggerAlertSweep = async () => {
    setIsSweepingAlerts(true);
    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(activeSlug)}/inventory/alerts`,
        { method: "POST" }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to trigger alert sweep");
      }
      const data = await res.json();
      setToast({
        type: "success",
        message: `Stock sweep completed: evaluated ${data.totalEvaluated} items (${data.activeAlertsCount} active alerts, ${data.resolvedCount} resolved).`,
      });
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Error during alert sweep",
      });
    } finally {
      setIsSweepingAlerts(false);
    }
  };

  // Open Manual Stock Adjustment Modal globally from page header
  const handleOpenGlobalAdjust = () => {
    setSelectedInventoryId(inventoryItems[0]?.id || "");
    setAdjustType("ADD");
    setAdjustQuantity(1);
    setAdjustReason("");
    setAdjustReference("");
    setAdjustError(null);
    setAdjustModalOpen(true);
  };

  // Submit Manual Stock Adjustment
  const handleSubmitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdjustError(null);

    if (!selectedInventoryId) {
      setAdjustError("Please select a product or variant item to adjust.");
      return;
    }

    if (!adjustReason.trim()) {
      setAdjustError("A reason is strictly required for manual stock adjustments.");
      return;
    }

    if (adjustType !== "CORRECTION" && adjustQuantity <= 0) {
      setAdjustError("Adjustment quantity must be greater than zero.");
      return;
    }

    if (computedNewPhysical < 0) {
      setAdjustError("Physical stock cannot become negative.");
      return;
    }

    if (computedNewPhysical < reservedStock) {
      setAdjustError(
        `Physical stock cannot be reduced below ${reservedStock} currently reserved units. Fulfill or release reservations first.`
      );
      return;
    }

    setIsSubmittingAdjust(true);

    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(activeSlug)}/inventory/adjust`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            inventoryId: selectedInventoryId,
            adjustmentType: adjustType,
            quantity: adjustQuantity,
            reason: adjustReason.trim(),
            reference: adjustReference.trim() || undefined,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to adjust stock.");
      }

      setToast({
        type: "success",
        message: `Successfully recorded ${adjustType.replace(/_/g, " ")} adjustment for ${selectedAdjustItem?.product.name ?? "item"}. (New Stock: ${computedNewPhysical})`,
      });

      setAdjustModalOpen(false);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      console.error("Adjustment error:", err);
      setAdjustError(err instanceof Error ? err.message : "Error executing stock adjustment.");
    } finally {
      setIsSubmittingAdjust(false);
    }
  };

  // Open Configure Settings Modal
  const handleOpenConfigure = (item: InventoryItemData) => {
    setConfiguringItem(item);
    setConfigTrackingMode(item.trackingMode);
    setConfigThreshold(item.lowStockThreshold ?? 5);
    setConfigBackorders(item.allowBackorders);
    setConfigMtoDuration(item.productionDurationDays ?? 3);
    setConfigMtoBuffer(item.preparationBufferDays ?? 0);
    setConfigMtoWeekends(item.weekendsCountAsWorkingDays ?? false);
    setConfigMtoApproval(item.requiresManualApproval ?? false);
    setConfigMtoAccepting(item.isAcceptingOrders ?? true);
    setConfigMtoNotes(item.productionNotes || "");
  };

  // Submit Configuration Update
  const handleSubmitConfigure = async () => {
    if (!configuringItem) return;

    setIsSubmittingConfig(true);

    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(activeSlug)}/inventory/${encodeURIComponent(configuringItem.id)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            trackingMode: configTrackingMode,
            lowStockThreshold: configThreshold,
            allowBackorders: configBackorders,
            productionDurationDays: configTrackingMode === "MADE_TO_ORDER" ? Math.max(1, configMtoDuration) : undefined,
            preparationBufferDays: configTrackingMode === "MADE_TO_ORDER" ? Math.max(0, configMtoBuffer) : undefined,
            weekendsCountAsWorkingDays: configTrackingMode === "MADE_TO_ORDER" ? configMtoWeekends : undefined,
            requiresManualApproval: configTrackingMode === "MADE_TO_ORDER" ? configMtoApproval : undefined,
            isAcceptingOrders: configTrackingMode === "MADE_TO_ORDER" ? configMtoAccepting : undefined,
            productionNotes: configTrackingMode === "MADE_TO_ORDER" ? configMtoNotes.trim() || null : undefined,
          }),
        }
      );

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to update inventory settings.");
      }

      setToast({
        type: "success",
        message: `Updated inventory settings for ${configuringItem.product.name}.`,
      });

      setConfiguringItem(null);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      console.error("Configuration error:", err);
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Error saving settings.",
      });
    } finally {
      setIsSubmittingConfig(false);
    }
  };

  // Open Movement History Modal & Fetch History
  const handleOpenHistory = async (item: InventoryItemData) => {
    setHistoryItem(item);
    setLoadingMovements(true);
    setMovements([]);

    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(activeSlug)}/inventory/${encodeURIComponent(item.id)}/movements`,
        { method: "GET", cache: "no-store" }
      );

      if (!res.ok) throw new Error("Failed to load movement ledger");
      const data = await res.json();
      setMovements(data.movements || []);
    } catch (err) {
      console.error("Movements error:", err);
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Could not load history.",
      });
    } finally {
      setLoadingMovements(false);
    }
  };

  // Stock status pill helper
  const getStockStatus = (item: InventoryItemData) => {
    if (item.trackingMode === "MADE_TO_ORDER") {
      if (item.isAcceptingOrders === false) {
        return {
          label: "Orders Paused",
          badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
        };
      }
      return {
        label: item.requiresManualApproval ? "MTO • Approval Req." : "MTO • Active",
        badgeClass: "bg-[var(--ip-lavender)] text-[#833AB4] border-[#833AB4]/25",
      };
    }
    if (item.trackingMode === "NOT_TRACKED") {
      return {
        label: "Not Tracked",
        badgeClass: "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] border-[var(--ip-border)]",
      };
    }
    if (item.availableQuantity <= 0) {
      return {
        label: "Out of Stock",
        badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
      };
    }
    if (item.availableQuantity <= (item.lowStockThreshold ?? 5)) {
      return {
        label: "Low Stock",
        badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
      };
    }
    return {
      label: "In Stock",
      badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  };

  // Movement type badge styling helper
  const getMovementBadgeClass = (type: string) => {
    switch (type) {
      case "STOCK_ADDED":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "STOCK_REMOVED":
        return "bg-rose-50 text-rose-700 border-rose-200";
      case "MANUAL_ADJUSTMENT":
        return "bg-[var(--ip-lavender)] text-[#833AB4] border-[#833AB4]/25";
      case "DAMAGED":
        return "bg-amber-50 text-amber-800 border-amber-200";
      case "RETURNED":
        return "bg-purple-50 text-purple-700 border-purple-200";
      case "OPENING_STOCK":
        return "bg-cyan-50 text-cyan-700 border-cyan-200";
      case "ORDER_RESERVED":
        return "bg-orange-50 text-orange-700 border-orange-200";
      case "ORDER_RELEASED":
        return "bg-teal-50 text-teal-700 border-teal-200";
      case "ORDER_COMMITTED":
        return "bg-[var(--ip-lavender)] text-[#833AB4] border-[#833AB4]/25";
      default:
        return "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] border-[var(--ip-border)]";
    }
  };

  // Reset filters
  const handleResetFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setCategory("");
    setTrackingMode("");
    setLowStockOnly(false);
    setOutOfStockOnly(false);
    setSortBy("updatedAt");
    setSortOrder("desc");
    setPage(1);
  };

  const isFiltered = Boolean(
    debouncedSearch || category || trackingMode || lowStockOnly || outOfStockOnly
  );

  return (
    <div className="min-h-screen bg-[var(--ip-bg-secondary)] text-[var(--ip-text)] flex">
      {/* Sidebar */}
      <DashboardSidebar
        currentWorkspace={activeWorkspace}
        user={user}
        mobileOpen={mobileMenuOpen}
        onMobileClose={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <DashboardHeader
          workspaces={workspaces}
          currentSlug={activeSlug}
          onWorkspaceChange={handleWorkspaceChange}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          user={user}
        />

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
          {/* Toast Notification Banner */}
          {toast && (
            <div
              className={`p-4 rounded-xl border text-sm flex items-center justify-between shadow-xs ${
                toast.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : toast.type === "error"
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : "bg-[var(--ip-lavender)] border-[#833AB4]/25 text-blue-800"
              }`}
            >
              <span>{toast.message}</span>
              <button
                onClick={() => setToast(null)}
                className="text-xs font-semibold underline ml-4 hover:opacity-80"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Header Section */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--ip-text)]">
                Inventory
              </h1>
              <p className="mt-1 text-sm text-[var(--ip-text-secondary)] max-w-2xl">
                Track on-hand stock, manage reservations, configure low-stock alerts, and inspect movement ledgers.
              </p>
            </div>

            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={handleOpenGlobalAdjust}
                className="inline-flex items-center px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#833AB4] hover:bg-[#712F9D] shadow-xs transition"
              >
                <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Adjust Stock
              </button>
              <Link
                href={`/dashboard/products?workspace=${encodeURIComponent(activeSlug)}`}
                className="inline-flex items-center px-4 py-2.5 rounded-lg text-sm font-semibold text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] border border-[var(--ip-border)] hover:bg-[var(--ip-bg-secondary)] shadow-xs transition"
              >
                <svg className="w-4 h-4 mr-2 text-[var(--ip-text-secondary)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                </svg>
                Catalogue Products
              </Link>
            </div>
          </div>

          {/* TASK 1: Overview Summary KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
            {/* 1. Total Tracked */}
            <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] p-4 shadow-xs">
              <span className="text-[11px] font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider block truncate">
                Tracked Items
              </span>
              <span className="text-2xl font-extrabold text-[var(--ip-text)] mt-1 block">
                {summaryLoading ? "—" : summary?.totalTrackedItems ?? 0}
              </span>
            </div>

            {/* 2. Total Physical Stock */}
            <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] p-4 shadow-xs">
              <span className="text-[11px] font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider block truncate">
                Physical Stock
              </span>
              <span className="text-2xl font-extrabold text-[var(--ip-text)] mt-1 block">
                {summaryLoading ? "—" : summary?.totalPhysicalStock ?? 0}
              </span>
            </div>

            {/* 3. Reserved Units */}
            <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] p-4 shadow-xs">
              <span className="text-[11px] font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider block truncate">
                Reserved Units
              </span>
              <span className="text-2xl font-extrabold text-amber-600 mt-1 block">
                {summaryLoading ? "—" : summary?.totalReservedStock ?? 0}
              </span>
            </div>

            {/* 4. Available Units */}
            <div className="bg-[var(--ip-surface)] rounded-xl border border-emerald-200 bg-emerald-50/20 p-4 shadow-xs">
              <span className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider block truncate">
                Available Units
              </span>
              <span className="text-2xl font-extrabold text-emerald-700 mt-1 block">
                {summaryLoading ? "—" : summary?.totalAvailableStock ?? 0}
              </span>
            </div>

            {/* 5. Low-Stock Alert */}
            <div
              className={`rounded-xl border p-4 shadow-xs transition ${
                summary && summary.lowStockCount > 0
                  ? "bg-amber-50/50 border-amber-300"
                  : "bg-[var(--ip-surface)] border-[var(--ip-border)]"
              }`}
            >
              <span className="text-[11px] font-semibold text-amber-800 uppercase tracking-wider block truncate">
                Low Stock
              </span>
              <span
                className={`text-2xl font-extrabold mt-1 block ${
                  summary && summary.lowStockCount > 0 ? "text-amber-700" : "text-[var(--ip-text)]"
                }`}
              >
                {summaryLoading ? "—" : summary?.lowStockCount ?? 0}
              </span>
            </div>

            {/* 6. Out of Stock */}
            <div
              className={`rounded-xl border p-4 shadow-xs transition ${
                summary && summary.outOfStockCount > 0
                  ? "bg-rose-50/50 border-rose-300"
                  : "bg-[var(--ip-surface)] border-[var(--ip-border)]"
              }`}
            >
              <span className="text-[11px] font-semibold text-rose-800 uppercase tracking-wider block truncate">
                Out of Stock
              </span>
              <span
                className={`text-2xl font-extrabold mt-1 block ${
                  summary && summary.outOfStockCount > 0 ? "text-rose-700" : "text-[var(--ip-text)]"
                }`}
              >
                {summaryLoading ? "—" : summary?.outOfStockCount ?? 0}
              </span>
            </div>

            {/* 7. Made-to-Order */}
            <div className="bg-[var(--ip-surface)] rounded-xl border border-indigo-100 bg-[var(--ip-lavender)]/20 p-4 shadow-xs">
              <span className="text-[11px] font-semibold text-[#833AB4] uppercase tracking-wider block truncate">
                Made to Order
              </span>
              <span className="text-2xl font-extrabold text-[#833AB4] mt-1 block">
                {summaryLoading ? "—" : summary?.byTrackingMode?.MADE_TO_ORDER ?? 0}
              </span>
            </div>
          </div>

          {/* Active Alerts Attention Banner */}
          {alertCounts.totalActive > 0 && activeTab !== "alerts" && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-sm shrink-0">
                  Alert:
                </div>
                <div>
                  <p className="text-sm font-bold text-amber-900">
                    Stock Attention Needed: {alertCounts.totalActive} active stock {alertCounts.totalActive === 1 ? "alert" : "alerts"}
                  </p>
                  <p className="text-xs text-amber-700">
                    {alertCounts.outOfStockActive > 0 && `${alertCounts.outOfStockActive} out of stock`}
                    {alertCounts.outOfStockActive > 0 && alertCounts.lowStockActive > 0 && " • "}
                    {alertCounts.lowStockActive > 0 && `${alertCounts.lowStockActive} low stock`}
                    . Replenish on-hand quantities to automatically resolve active alerts.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("alerts")}
                className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-lg text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 transition shrink-0"
              >
                Review Alerts &rarr;
              </button>
            </div>
          )}

          {/* View Mode Tabs: Stock Inventory vs Movement Ledger vs Low-Stock Alerts */}
          <div className="flex items-center space-x-2 border-b border-[var(--ip-border)]">
            <button
              type="button"
              onClick={() => setActiveTab("stock")}
              className={`pb-3 px-4 text-sm font-bold border-b-2 flex items-center transition ${
                activeTab === "stock"
                  ? "border-blue-600 text-[#833AB4]"
                  : "border-transparent text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
              }`}
            >
              <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
              </svg>
              Stock Inventory
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("movements")}
              className={`pb-3 px-4 text-sm font-bold border-b-2 flex items-center transition ${
                activeTab === "movements"
                  ? "border-blue-600 text-[#833AB4]"
                  : "border-transparent text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
              }`}
            >
              <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Movement History Ledger
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("alerts")}
              className={`pb-3 px-4 text-sm font-bold border-b-2 flex items-center transition ${
                activeTab === "alerts"
                  ? "border-blue-600 text-[#833AB4]"
                  : "border-transparent text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
              }`}
            >
              <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              Low-Stock Alerts
              {alertCounts.totalActive > 0 && (
                <span className="ml-2 px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-rose-100 text-rose-700">
                  {alertCounts.totalActive}
                </span>
              )}
            </button>
          </div>

          {activeTab === "stock" ? (
            <div className="space-y-6">
              {/* TASK 3: Search, Filters & Controls Bar */}
              <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] p-4 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              {/* Search Bar */}
              <div className="relative flex-1 min-w-[240px]">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--ip-text-muted)]">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
                <input
                  type="text"
                  placeholder="Search by product name, SKU or variant..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-[var(--ip-border)] rounded-lg text-sm bg-[var(--ip-surface)] text-[var(--ip-text)] placeholder:text-[var(--ip-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20 focus:border-[#833AB4]"
                />
                {search && (
                  <button
                    onClick={() => setSearch("")}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-[var(--ip-text-muted)] hover:text-[var(--ip-text-secondary)] text-xs"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Filters Group */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Category Select */}
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setPage(1);
                  }}
                  className="px-3 py-2 border border-[var(--ip-border)] rounded-lg text-xs font-medium bg-[var(--ip-surface)] text-[var(--ip-text-secondary)] focus:ring-2 focus:ring-[#833AB4]/20 outline-none"
                >
                  <option value="">All Categories</option>
                  <option value="CLOTHING">Clothing</option>
                  <option value="JEWELLERY">Jewellery</option>
                  <option value="FOOD">Food & Snacks</option>
                  <option value="BEAUTY">Beauty</option>
                  <option value="OTHER">Other</option>
                </select>

                {/* Tracking Mode Select */}
                <select
                  value={trackingMode}
                  onChange={(e) => {
                    setTrackingMode(e.target.value);
                    setPage(1);
                  }}
                  className="px-3 py-2 border border-[var(--ip-border)] rounded-lg text-xs font-medium bg-[var(--ip-surface)] text-[var(--ip-text-secondary)] focus:ring-2 focus:ring-[#833AB4]/20 outline-none"
                >
                  <option value="">All Tracking Modes</option>
                  <option value="TRACK_QUANTITY">Track Quantity</option>
                  <option value="MADE_TO_ORDER">Made to Order</option>
                  <option value="NOT_TRACKED">Not Tracked</option>
                </select>

                {/* Quick Toggle: Low Stock */}
                <button
                  type="button"
                  onClick={() => {
                    setLowStockOnly(!lowStockOnly);
                    setOutOfStockOnly(false);
                    setPage(1);
                  }}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold border transition flex items-center ${
                    lowStockOnly
                      ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                      : "bg-[var(--ip-surface)] text-[var(--ip-text-secondary)] border-[var(--ip-border)] hover:bg-[var(--ip-bg-secondary)]"
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400 mr-1.5" />
                  Low Stock
                </button>

                {/* Quick Toggle: Out of Stock */}
                <button
                  type="button"
                  onClick={() => {
                    setOutOfStockOnly(!outOfStockOnly);
                    setLowStockOnly(false);
                    setPage(1);
                  }}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold border transition flex items-center ${
                    outOfStockOnly
                      ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                      : "bg-[var(--ip-surface)] text-[var(--ip-text-secondary)] border-[var(--ip-border)] hover:bg-[var(--ip-bg-secondary)]"
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-rose-400 mr-1.5" />
                  Out of Stock
                </button>

                {/* Sort Option */}
                <select
                  value={`${sortBy}_${sortOrder}`}
                  onChange={(e) => {
                    const [sBy, sOrder] = e.target.value.split("_");
                    setSortBy(sBy);
                    setSortOrder(sOrder as "asc" | "desc");
                  }}
                  className="px-3 py-2 border border-[var(--ip-border)] rounded-lg text-xs font-medium bg-[var(--ip-surface)] text-[var(--ip-text-secondary)] focus:ring-2 focus:ring-[#833AB4]/20 outline-none"
                >
                  <option value="updatedAt_desc">Recently Updated</option>
                  <option value="physicalQuantity_desc">Highest Physical Stock</option>
                  <option value="physicalQuantity_asc">Lowest Physical Stock</option>
                  <option value="createdAt_desc">Newest First</option>
                </select>

                {/* Reset Filters button */}
                {isFiltered && (
                  <button
                    onClick={handleResetFilters}
                    className="px-3 py-2 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline transition"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* TASK 2: Inventory Listing Table */}
          <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] overflow-hidden shadow-xs">
            {/* Error Banner */}
            {error && (
              <div className="p-4 bg-rose-50 border-b border-rose-200 text-sm text-rose-800 flex items-center justify-between">
                <span>{error}</span>
                <button
                  onClick={() => setRefreshKey((k) => k + 1)}
                  className="text-xs font-bold underline hover:opacity-80"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[var(--ip-divider)] text-left text-xs">
                <thead className="bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3.5 px-4 w-12 text-center">Image</th>
                    <th className="py-3.5 px-4">Product Name</th>
                    <th className="py-3.5 px-4">SKU / Variant</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4">Tracking Mode</th>
                    <th className="py-3.5 px-4 text-right">Physical</th>
                    <th className="py-3.5 px-4 text-right">Reserved</th>
                    <th className="py-3.5 px-4 text-right">Available</th>
                    <th className="py-3.5 px-4 text-center">Threshold</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[var(--ip-divider)]">
                  {loading ? (
                    // Loading Skeletons
                    Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="py-3.5 px-4 text-center">
                          <div className="w-10 h-10 bg-[var(--ip-border)] rounded-lg mx-auto" />
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="w-32 h-3.5 bg-[var(--ip-border)] rounded mb-1" />
                          <div className="w-16 h-2.5 bg-[var(--ip-bg-secondary)] rounded" />
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="w-20 h-3 bg-[var(--ip-border)] rounded" />
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="w-16 h-3 bg-[var(--ip-border)] rounded" />
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="w-24 h-4 bg-[var(--ip-border)] rounded-full" />
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="w-8 h-3.5 bg-[var(--ip-border)] rounded ml-auto" />
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="w-8 h-3.5 bg-[var(--ip-border)] rounded ml-auto" />
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="w-8 h-3.5 bg-[var(--ip-border)] rounded ml-auto" />
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="w-6 h-3 bg-[var(--ip-border)] rounded mx-auto" />
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="w-16 h-4 bg-[var(--ip-border)] rounded-full mx-auto" />
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="w-16 h-6 bg-[var(--ip-border)] rounded ml-auto" />
                        </td>
                      </tr>
                    ))
                  ) : inventoryItems.length === 0 ? (
                    // Empty State
                    <tr>
                      <td colSpan={11} className="py-16 text-center">
                        <div className="max-w-sm mx-auto flex flex-col items-center">
                          <div className="w-12 h-12 rounded-full bg-[var(--ip-bg-secondary)] text-[var(--ip-text-muted)] flex items-center justify-center mb-3">
                            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                            </svg>
                          </div>
                          <h3 className="text-base font-bold text-[var(--ip-text)]">
                            No Inventory Records Found
                          </h3>
                          <p className="text-xs text-[var(--ip-text-secondary)] mt-1">
                            {isFiltered
                              ? "No inventory matches your current search or filter criteria. Try adjusting your filters."
                              : "Inventory is automatically generated when products and variants are created or imported."}
                          </p>
                          <div className="mt-4 flex gap-2">
                            {isFiltered ? (
                              <button
                                onClick={handleResetFilters}
                                className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition"
                              >
                                Clear Filters
                              </button>
                            ) : (
                              <Link
                                href={`/dashboard/products/new?workspace=${encodeURIComponent(activeSlug)}`}
                                className="px-4 py-2 bg-[#833AB4] text-white rounded-lg text-xs font-semibold hover:bg-[#712F9D] transition"
                              >
                                Add a Product
                              </Link>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    // Data Rows
                    inventoryItems.map((item) => {
                      const status = getStockStatus(item);
                      const imgUrl =
                        item.variant?.images?.[0]?.imageUrl ||
                        item.product.images?.[0]?.imageUrl;

                      return (
                        <tr key={item.id} className="hover:bg-[var(--ip-bg-secondary)]/80 transition">
                          {/* Image */}
                          <td className="py-3.5 px-4 text-center">
                            {imgUrl ? (
                              <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] mx-auto shrink-0">
                                <Image
                                  src={imgUrl}
                                  alt={item.product.name}
                                  fill
                                  sizes="40px"
                                  className="object-cover"
                                />
                              </div>
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] text-[var(--ip-text-muted)] flex items-center justify-center mx-auto text-xs font-bold">
                                {item.product.name.charAt(0).toUpperCase()}
                              </div>
                            )}
                          </td>

                          {/* Product Name */}
                          <td className="py-3.5 px-4 font-medium text-[var(--ip-text)] max-w-xs truncate">
                            <span className="block truncate">{item.product.name}</span>
                            <span className="text-[11px] text-[var(--ip-text-muted)] font-mono">
                              /{item.product.slug}
                            </span>
                          </td>

                          {/* SKU / Variant */}
                          <td className="py-3.5 px-4">
                            <span className="font-mono font-semibold text-[var(--ip-text)] block">
                              {item.variant?.sku || "PRODUCT-LEVEL"}
                            </span>
                            <span className="text-[11px] text-[var(--ip-text-secondary)]">
                              {item.variant?.variantName || "Default"}
                            </span>
                          </td>

                          {/* Category */}
                          <td className="py-3.5 px-4">
                            <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]">
                              {item.product.category}
                            </span>
                          </td>

                          {/* Tracking Mode */}
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                item.trackingMode === "TRACK_QUANTITY"
                                  ? "bg-[var(--ip-lavender)] text-[#833AB4] border border-[#833AB4]/25"
                                  : item.trackingMode === "MADE_TO_ORDER"
                                  ? "bg-[var(--ip-lavender)] text-[#833AB4] border border-[#833AB4]/25"
                                  : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] border border-[var(--ip-border)]"
                              }`}
                            >
                              {item.trackingMode === "MADE_TO_ORDER"
                                ? `Made to Order (${item.productionDurationDays ?? 3}d)`
                                : item.trackingMode.replace(/_/g, " ")}
                            </span>
                          </td>

                          {/* Physical Stock */}
                          <td className="py-3.5 px-4 text-right font-medium text-[var(--ip-text)]">
                            {item.physicalQuantity}
                          </td>

                          {/* Reserved Stock */}
                          <td className="py-3.5 px-4 text-right text-amber-600 font-medium">
                            {item.reservedQuantity}
                          </td>

                          {/* Available Stock */}
                          <td className="py-3.5 px-4 text-right">
                            <span
                              className={`text-sm font-bold ${
                                item.availableQuantity <= 0 && item.trackingMode === "TRACK_QUANTITY"
                                  ? "text-rose-600"
                                  : item.availableQuantity <= (item.lowStockThreshold ?? 5) && item.trackingMode === "TRACK_QUANTITY"
                                  ? "text-amber-600"
                                  : "text-emerald-700"
                              }`}
                            >
                              {item.trackingMode === "TRACK_QUANTITY"
                                ? item.availableQuantity
                                : "—"}
                            </span>
                          </td>

                          {/* Threshold */}
                          <td className="py-3.5 px-4 text-center text-[var(--ip-text-secondary)] font-mono">
                            {item.lowStockThreshold ?? "—"}
                          </td>

                          {/* Status */}
                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${status.badgeClass}`}
                            >
                              {status.label}
                            </span>
                          </td>

                          {/* TASK 4: Actions */}
                          <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                            {/* Quick Adjust Button */}
                            <button
                              type="button"
                              onClick={() => handleOpenAdjust(item)}
                              title="Update physical stock count"
                              className="px-2.5 py-1 text-xs font-semibold rounded-md border border-[var(--ip-border)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] shadow-2xs transition"
                            >
                              Adjust
                            </button>

                            {/* Configure Settings Button */}
                            <button
                              type="button"
                              onClick={() => handleOpenConfigure(item)}
                              title="Configure tracking mode and thresholds"
                              className="px-2.5 py-1 text-xs font-semibold rounded-md border border-[var(--ip-border)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] shadow-2xs transition"
                            >
                              Settings
                            </button>

                            {/* Movement History Button */}
                            <button
                              type="button"
                              onClick={() => handleOpenHistory(item)}
                              title="View audit movement ledger"
                              className="p-1 rounded-md text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)] hover:bg-[var(--ip-bg-secondary)] transition inline-flex items-center align-middle"
                            >
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {pagination.totalPages > 1 && (
              <div className="px-4 py-3 border-t border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] flex items-center justify-between text-xs text-[var(--ip-text-secondary)]">
                <span>
                  Showing page <strong>{pagination.page}</strong> of{" "}
                  <strong>{pagination.totalPages}</strong> ({pagination.total} total items)
                </span>

                <div className="flex items-center space-x-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] disabled:opacity-50 disabled:cursor-not-allowed font-medium transition"
                  >
                    Previous
                  </button>
                  <button
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                    className="px-3 py-1.5 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] disabled:opacity-50 disabled:cursor-not-allowed font-medium transition"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : activeTab === "movements" ? (
        /* =========================================================================
            TASK 4: Detailed Movement History Ledger View
        ========================================================================= */
        <div className="space-y-4">
          {/* Movement Filters Bar */}
          <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] p-4 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--ip-divider)]">
              <div>
                <h3 className="text-base font-bold text-[var(--ip-text)]">
                  Audit Movement History Ledger
                </h3>
                <p className="text-xs text-[var(--ip-text-secondary)] mt-0.5">
                  Detailed ledger showing additions, reductions, corrections, damage, and customer returns across all items.
                </p>
              </div>

              {(movementProductFilter || movementVariantFilter || movementTypeFilter || movementStartDate || movementEndDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setMovementProductFilter("");
                    setMovementVariantFilter("");
                    setMovementTypeFilter("");
                    setMovementStartDate("");
                    setMovementEndDate("");
                    setMovementPage(1);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[var(--ip-border)] text-xs font-semibold text-rose-600 hover:bg-rose-50 transition"
                >
                  Reset Filters
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              {/* Product Filter */}
              <div>
                <label className="block text-[var(--ip-text-secondary)] font-semibold mb-1">Product</label>
                <select
                  value={movementProductFilter}
                  onChange={(e) => {
                    setMovementProductFilter(e.target.value);
                    setMovementVariantFilter("");
                    setMovementPage(1);
                  }}
                  className="w-full px-2.5 py-2 border border-[var(--ip-border)] rounded-lg bg-[var(--ip-surface)] text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20"
                >
                  <option value="">All Products</option>
                  {uniqueProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Variant Filter */}
              <div>
                <label className="block text-[var(--ip-text-secondary)] font-semibold mb-1">Variant / SKU</label>
                <select
                  value={movementVariantFilter}
                  onChange={(e) => {
                    setMovementVariantFilter(e.target.value);
                    setMovementPage(1);
                  }}
                  className="w-full px-2.5 py-2 border border-[var(--ip-border)] rounded-lg bg-[var(--ip-surface)] text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20"
                >
                  <option value="">All Variants</option>
                  {uniqueVariants
                    .filter((v) => !movementProductFilter || v.productId === movementProductFilter)
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                </select>
              </div>

              {/* Movement Type Filter */}
              <div>
                <label className="block text-[var(--ip-text-secondary)] font-semibold mb-1">Movement Type</label>
                <select
                  value={movementTypeFilter}
                  onChange={(e) => {
                    setMovementTypeFilter(e.target.value);
                    setMovementPage(1);
                  }}
                  className="w-full px-2.5 py-2 border border-[var(--ip-border)] rounded-lg bg-[var(--ip-surface)] text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20"
                >
                  <option value="">All Movement Types</option>
                  <option value="STOCK_ADDED">Stock Added (Restock)</option>
                  <option value="STOCK_REMOVED">Stock Removed</option>
                  <option value="MANUAL_ADJUSTMENT">Manual Adjustment (Count Correction)</option>
                  <option value="DAMAGED">Damaged Stock</option>
                  <option value="RETURNED">Returned Stock</option>
                  <option value="OPENING_STOCK">Opening Stock</option>
                  <option value="ORDER_RESERVED">Order Reserved</option>
                  <option value="ORDER_RELEASED">Order Released</option>
                  <option value="ORDER_COMMITTED">Order Committed</option>
                </select>
              </div>

              {/* From Date */}
              <div>
                <label className="block text-[var(--ip-text-secondary)] font-semibold mb-1">From Date</label>
                <input
                  type="date"
                  value={movementStartDate}
                  onChange={(e) => {
                    setMovementStartDate(e.target.value);
                    setMovementPage(1);
                  }}
                  className="w-full px-2.5 py-1.5 border border-[var(--ip-border)] rounded-lg bg-[var(--ip-surface)] text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20"
                />
              </div>

              {/* To Date */}
              <div>
                <label className="block text-[var(--ip-text-secondary)] font-semibold mb-1">To Date</label>
                <input
                  type="date"
                  value={movementEndDate}
                  onChange={(e) => {
                    setMovementEndDate(e.target.value);
                    setMovementPage(1);
                  }}
                  className="w-full px-2.5 py-1.5 border border-[var(--ip-border)] rounded-lg bg-[var(--ip-surface)] text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20"
                />
              </div>
            </div>
          </div>

          {/* Movement History Table */}
          <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--ip-bg-secondary)] border-b border-[var(--ip-border)] text-[var(--ip-text-secondary)] font-semibold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Date & Time</th>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Variant / SKU</th>
                    <th className="py-3 px-4 text-center">Movement Type</th>
                    <th className="py-3 px-4 text-right">Change</th>
                    <th className="py-3 px-4 text-right">Stock (Prev → New)</th>
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4">Reason / Note</th>
                    <th className="py-3 px-4">Performed By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ip-divider)]">
                  {loadingWorkspaceMovements ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-[var(--ip-text-muted)]">
                        Loading movement history ledger...
                      </td>
                    </tr>
                  ) : workspaceMovements.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-[var(--ip-text-muted)]">
                        No stock movements recorded matching the selected filters.
                      </td>
                    </tr>
                  ) : (
                    workspaceMovements.map((m) => (
                      <tr key={m.id} className="hover:bg-[var(--ip-bg-secondary)]/80 transition">
                        <td className="py-3 px-4 text-[var(--ip-text-secondary)] font-mono text-[11px] whitespace-nowrap">
                          {new Date(m.createdAt).toLocaleDateString("en-IN", {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}{" "}
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[var(--ip-text)]">
                          {m.inventory?.product?.name || "Product"}
                        </td>
                        <td className="py-3 px-4 font-mono text-[var(--ip-text-secondary)]">
                          {m.inventory?.variant?.sku || m.inventory?.variant?.variantName || "Standard (No Variant)"}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${getMovementBadgeClass(
                              m.movementType
                            )}`}
                          >
                            {m.movementType.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold">
                          <span
                            className={
                              m.quantity > 0
                                ? "text-emerald-600"
                                : m.quantity < 0
                                ? "text-rose-600"
                                : "text-[var(--ip-text-secondary)]"
                            }
                          >
                            {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[var(--ip-text-secondary)] whitespace-nowrap">
                          {m.previousQuantity} →{" "}
                          <strong className="text-[var(--ip-text)]">{m.newQuantity}</strong>
                        </td>
                        <td className="py-3 px-4 text-[var(--ip-text-secondary)] font-mono text-[11px]">
                          {m.referenceId || m.referenceType || "—"}
                        </td>
                        <td className="py-3 px-4 text-[var(--ip-text-secondary)] max-w-xs truncate" title={m.note || ""}>
                          {m.note || "—"}
                        </td>
                        <td className="py-3 px-4 text-[var(--ip-text-secondary)] whitespace-nowrap">
                          {m.performer ? (
                            <div>
                              <span className="font-semibold text-[var(--ip-text)] block">
                                {m.performer.name}
                              </span>
                              {m.performer.email && (
                                <span className="text-[10px] text-[var(--ip-text-muted)] block font-mono">
                                  {m.performer.email}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[var(--ip-text-muted)]">System</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Movements Pagination Controls */}
            {movementPagination.totalPages > 1 && (
              <div className="px-4 py-3 border-t border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] flex items-center justify-between text-xs text-[var(--ip-text-secondary)]">
                <span>
                  Showing page <strong>{movementPagination.page}</strong> of{" "}
                  <strong>{movementPagination.totalPages}</strong> ({movementPagination.total} movements)
                </span>

                <div className="flex items-center space-x-2">
                  <button
                    disabled={movementPage <= 1}
                    onClick={() => setMovementPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] disabled:opacity-50 disabled:cursor-not-allowed font-medium transition"
                  >
                    Previous
                  </button>
                  <button
                    disabled={movementPage >= movementPagination.totalPages}
                    onClick={() => setMovementPage((p) => Math.min(movementPagination.totalPages, p + 1))}
                    className="px-3 py-1.5 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] disabled:opacity-50 disabled:cursor-not-allowed font-medium transition"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* =========================================================================
            TASK 5: Low-Stock & Out-of-Stock Alerts View
        ========================================================================= */
        <div className="space-y-4">
          {/* Alerts Filter & Action Bar */}
          <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] p-4 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--ip-divider)]">
              <div>
                <h3 className="text-base font-bold text-[var(--ip-text)] flex items-center">
                  Low-Stock & Out-of-Stock Alerts
                  {alertCounts.totalActive > 0 && (
                    <span className="ml-2.5 px-2 py-0.5 text-xs font-bold rounded-full bg-rose-100 text-rose-700">
                      {alertCounts.totalActive} active
                    </span>
                  )}
                </h3>
                <p className="text-xs text-[var(--ip-text-secondary)] mt-0.5">
                  Real-time stock threshold warnings. Alerts automatically resolve when inventory is replenished above threshold.
                </p>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleTriggerAlertSweep}
                  disabled={isSweepingAlerts}
                  className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] border border-[var(--ip-border)] hover:bg-[var(--ip-bg-secondary)] shadow-xs transition disabled:opacity-50"
                >
                  <svg
                    className={`w-3.5 h-3.5 mr-1.5 text-[var(--ip-text-secondary)] ${isSweepingAlerts ? "animate-spin" : ""}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                  {isSweepingAlerts ? "Sweeping Inventory..." : "Evaluate Stock Alerts"}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {/* Status Filter */}
              <div>
                <label className="block text-[var(--ip-text-secondary)] font-semibold mb-1">Alert Status</label>
                <select
                  value={alertStatusFilter}
                  onChange={(e) => {
                    setAlertStatusFilter(e.target.value);
                    setAlertPage(1);
                  }}
                  className="w-full px-2.5 py-2 border border-[var(--ip-border)] rounded-lg bg-[var(--ip-surface)] text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20"
                >
                  <option value="ACTIVE">Active Alerts Only</option>
                  <option value="ACKNOWLEDGED">Acknowledged</option>
                  <option value="RESOLVED">Resolved History</option>
                  <option value="ALL">All Alerts</option>
                </select>
              </div>

              {/* Alert Type Filter */}
              <div>
                <label className="block text-[var(--ip-text-secondary)] font-semibold mb-1">Alert Severity</label>
                <select
                  value={alertTypeFilter}
                  onChange={(e) => {
                    setAlertTypeFilter(e.target.value);
                    setAlertPage(1);
                  }}
                  className="w-full px-2.5 py-2 border border-[var(--ip-border)] rounded-lg bg-[var(--ip-surface)] text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20"
                >
                  <option value="">All Types (Low Stock & Out of Stock)</option>
                  <option value="OUT_OF_STOCK">Out of Stock Only</option>
                  <option value="LOW_STOCK">Low Stock Only</option>
                </select>
              </div>
            </div>
          </div>

          {/* Alerts Table */}
          <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--ip-bg-secondary)] border-b border-[var(--ip-border)] text-[var(--ip-text-secondary)] font-semibold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Severity</th>
                    <th className="py-3 px-4">Product / Item</th>
                    <th className="py-3 px-4">Variant / SKU</th>
                    <th className="py-3 px-4 text-center">Available / Threshold</th>
                    <th className="py-3 px-4">Alert Message</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Created Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ip-divider)]">
                  {alertsLoading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-[var(--ip-text-muted)]">
                        Loading inventory alerts...
                      </td>
                    </tr>
                  ) : alerts.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-[var(--ip-text-secondary)]">
                        <div className="max-w-sm mx-auto space-y-2">
                          
                          <p className="font-semibold text-[var(--ip-text-secondary)]">No alerts found</p>
                          <p className="text-xs text-[var(--ip-text-muted)]">
                            {alertStatusFilter === "ACTIVE"
                              ? "All tracked items currently maintain sufficient on-hand inventory levels."
                              : "No alerts match your selected filters."}
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    alerts.map((alert) => {
                      const inv = alert.inventory;
                      const isOutOfStock = alert.alertType === "OUT_OF_STOCK";

                      return (
                        <tr key={alert.id} className="hover:bg-[var(--ip-bg-secondary)]/70 transition">
                          {/* Alert Severity Badge */}
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                isOutOfStock
                                  ? "bg-rose-100 text-rose-800 border border-rose-200"
                                  : "bg-amber-100 text-amber-800 border border-amber-200"
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                                  isOutOfStock ? "bg-rose-600" : "bg-amber-600"
                                }`}
                              />
                              {isOutOfStock ? "OUT OF STOCK" : "LOW STOCK"}
                            </span>
                          </td>

                          {/* Product */}
                          <td className="py-3 px-4">
                            <div className="flex items-center space-x-3">
                              <div className="w-9 h-9 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] overflow-hidden relative shrink-0">
                                {inv.product.imageUrl ? (
                                  <Image
                                    src={inv.product.imageUrl}
                                    alt={inv.product.name}
                                    fill
                                    className="object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-[var(--ip-text-muted)]">
                                    <svg
                                      className="w-4 h-4"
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
                              </div>
                              <div className="min-w-0">
                                <span className="font-semibold text-[var(--ip-text)] block truncate">
                                  {inv.product.name}
                                </span>
                                <span className="text-[11px] text-[var(--ip-text-muted)] block">
                                  {inv.product.category}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Variant / SKU */}
                          <td className="py-3 px-4 whitespace-nowrap">
                            {inv.variant ? (
                              <div>
                                <span className="font-medium text-[var(--ip-text)] block">
                                  {inv.variant.variantName}
                                </span>
                                <span className="font-mono text-[10px] text-[var(--ip-text-muted)] block">
                                  SKU: {inv.variant.sku}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[var(--ip-text-muted)] italic">Standard (No Variants)</span>
                            )}
                          </td>

                          {/* Available vs Threshold */}
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <span
                              className={`font-extrabold ${
                                isOutOfStock ? "text-rose-600" : "text-amber-700"
                              }`}
                            >
                              {inv.availableQuantity}
                            </span>
                            <span className="text-[var(--ip-text-muted)] mx-1">/</span>
                            <span className="text-[var(--ip-text-secondary)] font-medium">
                              {inv.lowStockThreshold ?? 5} units
                            </span>
                          </td>

                          {/* Message */}
                          <td className="py-3 px-4 max-w-xs">
                            <p className="text-[var(--ip-text-secondary)] text-xs truncate" title={alert.message}>
                              {alert.message}
                            </p>
                          </td>

                          {/* Status */}
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                alert.status === "ACTIVE"
                                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                                  : alert.status === "ACKNOWLEDGED"
                                  ? "bg-[var(--ip-lavender)] text-[#833AB4] border border-[#833AB4]/25"
                                  : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              }`}
                            >
                              {alert.status}
                            </span>
                            {alert.resolvedAt && (
                              <span className="text-[10px] text-[var(--ip-text-muted)] block mt-0.5">
                                Resolved: {new Date(alert.resolvedAt).toLocaleDateString()}
                              </span>
                            )}
                          </td>

                          {/* Created Date */}
                          <td className="py-3 px-4 whitespace-nowrap text-[var(--ip-text-secondary)] font-mono text-[11px]">
                            {new Date(alert.createdAt).toLocaleString()}
                          </td>

                          {/* Quick Actions */}
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end space-x-1.5">
                              {/* 1. Quick Adjust Stock button */}
                              <button
                                type="button"
                                onClick={() => handleOpenAdjustFromAlert(alert)}
                                className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold text-white bg-[#833AB4] hover:bg-[#712F9D] shadow-xs transition"
                              >
                                Adjust Stock
                              </button>

                              {/* 2. Acknowledge button */}
                              {alert.status === "ACTIVE" && (
                                <button
                                  type="button"
                                  onClick={() => handleAcknowledgeAlert(alert.id)}
                                  className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] border border-[var(--ip-border)] hover:bg-[var(--ip-bg-secondary)] transition"
                                  title="Mark as Acknowledged"
                                >
                                  Acknowledge
                                </button>
                              )}

                              {/* 3. Resolve button */}
                              {alert.status !== "RESOLVED" && (
                                <button
                                  type="button"
                                  onClick={() => handleResolveAlert(alert.id)}
                                  className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition"
                                  title="Manually Mark Resolved"
                                >
                                  Resolve
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Alerts Pagination Controls */}
            {alertPagination.totalPages > 1 && (
              <div className="px-4 py-3 border-t border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] flex items-center justify-between text-xs text-[var(--ip-text-secondary)]">
                <span>
                  Showing page <strong>{alertPagination.page}</strong> of{" "}
                  <strong>{alertPagination.totalPages}</strong> ({alertPagination.total} alerts)
                </span>

                <div className="flex items-center space-x-2">
                  <button
                    disabled={alertPage <= 1}
                    onClick={() => setAlertPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] disabled:opacity-50 disabled:cursor-not-allowed font-medium transition"
                  >
                    Previous
                  </button>
                  <button
                    disabled={alertPage >= alertPagination.totalPages}
                    onClick={() => setAlertPage((p) => Math.min(alertPagination.totalPages, p + 1))}
                    className="px-3 py-1.5 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] disabled:opacity-50 disabled:cursor-not-allowed font-medium transition"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
        </main>
      </div>

      {/* =========================================================================
          MODAL 1: Comprehensive Manual Stock Adjustment Form
      ========================================================================= */}
      {adjustModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] max-w-lg w-full p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ip-divider)]">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--ip-lavender)] text-[#833AB4] flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--ip-text)]">
                    Manual Stock Adjustment
                  </h3>
                  <p className="text-xs text-[var(--ip-text-secondary)]">
                    Record inventory additions, reductions, cycle counts, or damages.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAdjustModalOpen(false)}
                className="text-[var(--ip-text-muted)] hover:text-[var(--ip-text-secondary)] p-1 rounded-lg"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmitAdjust} className="flex-1 overflow-y-auto my-4 space-y-4 pr-1">
              {/* Product / Variant Selection */}
              <div>
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                  Product / Variant Item *
                </label>
                <select
                  value={selectedInventoryId}
                  onChange={(e) => setSelectedInventoryId(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-xs bg-[var(--ip-surface)] text-[var(--ip-text)] font-medium focus:ring-2 focus:ring-[#833AB4]/20 outline-none"
                >
                  <option value="" disabled>Select an inventory item...</option>
                  {inventoryItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.product.name} {item.variant ? `• ${item.variant.variantName} (${item.variant.sku})` : "• (Base Product)"}
                    </option>
                  ))}
                </select>
              </div>

              {/* Current Stock Snapshot */}
              {selectedAdjustItem && (
                <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] text-center text-xs">
                  <div>
                    <span className="text-[var(--ip-text-secondary)] block">Current Physical</span>
                    <span className="text-base font-bold text-[var(--ip-text)]">
                      {currentPhysical}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--ip-text-secondary)] block">Reserved</span>
                    <span className="text-base font-bold text-amber-600">
                      {reservedStock}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--ip-text-secondary)] block">Available</span>
                    <span className="text-base font-bold text-emerald-600">
                      {Math.max(0, currentPhysical - reservedStock)}
                    </span>
                  </div>
                </div>
              )}

              {/* Adjustment Type Selector (5 Types) */}
              <div>
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1.5">
                  Adjustment Operation *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAdjustType("ADD")}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition text-left flex flex-col justify-between ${
                      adjustType === "ADD"
                        ? "bg-emerald-50 border-emerald-500 text-emerald-800 ring-2 ring-emerald-500/20"
                        : "bg-[var(--ip-surface)] border-[var(--ip-border)] text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)]"
                    }`}
                  >
                    <span className="font-bold">+ Add Stock</span>
                    <span className="text-[10px] text-[var(--ip-text-secondary)] font-normal">Restock / Received</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdjustType("REMOVE")}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition text-left flex flex-col justify-between ${
                      adjustType === "REMOVE"
                        ? "bg-rose-50 border-rose-500 text-rose-800 ring-2 ring-rose-500/20"
                        : "bg-[var(--ip-surface)] border-[var(--ip-border)] text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)]"
                    }`}
                  >
                    <span className="font-bold">- Remove Stock</span>
                    <span className="text-[10px] text-[var(--ip-text-secondary)] font-normal">Manual deduction</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdjustType("CORRECTION")}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition text-left flex flex-col justify-between ${
                      adjustType === "CORRECTION"
                        ? "bg-amber-50 border-amber-500 text-amber-800 ring-2 ring-amber-500/20"
                        : "bg-[var(--ip-surface)] border-[var(--ip-border)] text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)]"
                    }`}
                  >
                    <span className="font-bold">= Correct Stock</span>
                    <span className="text-[10px] text-[var(--ip-text-secondary)] font-normal">Cycle count audit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdjustType("DAMAGED")}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition text-left flex flex-col justify-between ${
                      adjustType === "DAMAGED"
                        ? "bg-red-50 border-red-500 text-red-800 ring-2 ring-red-500/20"
                        : "bg-[var(--ip-surface)] border-[var(--ip-border)] text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)]"
                    }`}
                  >
                    <span className="font-bold">Damaged</span>
                    <span className="text-[10px] text-[var(--ip-text-secondary)] font-normal">Loss or broken</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdjustType("RETURN")}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition text-left flex flex-col justify-between col-span-2 sm:col-span-1 ${
                      adjustType === "RETURN"
                        ? "bg-[var(--ip-lavender)] border-[#833AB4] text-indigo-800 ring-2 ring-[#833AB4]/20/20"
                        : "bg-[var(--ip-surface)] border-[var(--ip-border)] text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)]"
                    }`}
                  >
                    <span className="font-bold inline-flex items-center gap-1">
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l-4-4m0 0l4-4m-4 4h11a4 4 0 010 8h-1" />
                      </svg>
                      Return
                    </span>
                    <span className="text-[10px] text-[var(--ip-text-secondary)] font-normal">Customer return</span>
                  </button>
                </div>
              </div>

              {/* Quantity Input */}
              <div>
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                  {adjustType === "CORRECTION"
                    ? "New Target Physical Count *"
                    : "Quantity to Adjust *"}
                </label>
                <input
                  type="number"
                  min={adjustType === "CORRECTION" ? "0" : "1"}
                  value={adjustQuantity}
                  onChange={(e) => {
                    const parsed = parseInt(e.target.value);
                    setAdjustQuantity(isNaN(parsed) ? 0 : parsed);
                  }}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm bg-[var(--ip-surface)] text-[var(--ip-text)] focus:ring-2 focus:ring-[#833AB4]/20 outline-none font-mono"
                  placeholder={adjustType === "CORRECTION" ? "Enter exact count" : "Enter quantity"}
                  required
                />
              </div>

              {/* Real-time Calculation / Preview */}
              {selectedAdjustItem && (
                <div className="p-3 rounded-xl bg-[var(--ip-lavender)]/60 border border-[#833AB4]/25 text-xs space-y-1.5">
                  <div className="flex justify-between items-center text-[var(--ip-text-secondary)]">
                    <span>Previous Physical Stock:</span>
                    <span className="font-mono font-medium">{currentPhysical}</span>
                  </div>
                  <div className="flex justify-between items-center text-[var(--ip-text-secondary)]">
                    <span>Stock Change (Δ):</span>
                    <span
                      className={`font-mono font-bold ${
                        computedDelta > 0
                          ? "text-emerald-600"
                          : computedDelta < 0
                          ? "text-rose-600"
                          : "text-[var(--ip-text-secondary)]"
                      }`}
                    >
                      {computedDelta > 0 ? `+${computedDelta}` : computedDelta} units
                    </span>
                  </div>
                  <div className="flex justify-between items-center font-bold text-[var(--ip-text)] pt-1 border-t border-[#833AB4]/25">
                    <span>Projected Physical Stock:</span>
                    <span
                      className={`font-mono text-sm ${
                        computedNewPhysical < 0
                          ? "text-rose-600 font-extrabold"
                          : computedNewPhysical < reservedStock
                          ? "text-amber-600 font-extrabold"
                          : "text-[#833AB4]"
                      }`}
                    >
                      {computedNewPhysical}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-[var(--ip-text-secondary)]">
                    <span>Projected Available Stock:</span>
                    <span className="font-mono font-semibold text-emerald-700">
                      {Math.max(0, computedNewPhysical - reservedStock)}
                    </span>
                  </div>
                </div>
              )}

              {/* Validation Warning Callouts */}
              {computedNewPhysical < 0 && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
                  <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  <span><strong>Invalid Adjustment:</strong> Physical stock cannot become negative ({computedNewPhysical}).</span>
                </div>
              )}

              {computedNewPhysical >= 0 && computedNewPhysical < reservedStock && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center space-x-2">
                  <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  <span><strong>Stock Protected:</strong> Cannot reduce stock below {reservedStock} currently reserved units.</span>
                </div>
              )}

              {/* Adjustment Reason (Strictly Required) */}
              <div>
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                  Reason for Adjustment *
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="e.g., Weekly cycle audit count, supplier restock batch #44, water damage in warehouse..."
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-xs bg-[var(--ip-surface)] text-[var(--ip-text)] focus:ring-2 focus:ring-[#833AB4]/20 outline-none resize-none"
                />
              </div>

              {/* Reference / External Note (Optional) */}
              <div>
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                  Reference / Document ID <span className="text-[var(--ip-text-muted)] font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g., PO-88392, AUDIT-2026-02, RMA-774"
                  value={adjustReference}
                  onChange={(e) => setAdjustReference(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-xs bg-[var(--ip-surface)] text-[var(--ip-text)] focus:ring-2 focus:ring-[#833AB4]/20 outline-none"
                />
              </div>

              {/* Server-Side Error Alert */}
              {adjustError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {adjustError}
                </div>
              )}

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-[var(--ip-divider)]">
                <button
                  type="button"
                  disabled={isSubmittingAdjust}
                  onClick={() => setAdjustModalOpen(false)}
                  className="px-4 py-2 border border-[var(--ip-border)] rounded-lg text-xs font-semibold text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isSubmittingAdjust ||
                    !selectedInventoryId ||
                    !adjustReason.trim() ||
                    computedNewPhysical < 0 ||
                    computedNewPhysical < reservedStock ||
                    (adjustType !== "CORRECTION" && adjustQuantity <= 0)
                  }
                  className="px-5 py-2 bg-[#833AB4] hover:bg-[#712F9D] text-white rounded-lg text-xs font-semibold shadow-xs transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-1.5"
                >
                  {isSubmittingAdjust ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Recording...</span>
                    </>
                  ) : (
                    <span>Confirm & Execute Adjustment</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 2: Configure Inventory Settings
      ========================================================================= */}
      {configuringItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] max-w-md w-full p-6 shadow-xl animate-in fade-in zoom-in-95 duration-150">
            <div className="w-10 h-10 rounded-full bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] flex items-center justify-center mb-4">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </div>

            <h3 className="text-lg font-bold text-[var(--ip-text)]">
              Inventory Settings
            </h3>
            <p className="text-xs text-[var(--ip-text-secondary)] mt-1">
              Configure tracking preferences and low-stock alerts for {configuringItem.product.name}.
            </p>

            <div className="my-5 space-y-4">
              {/* Tracking Mode */}
              <div>
                <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                  Tracking Mode
                </label>
                <select
                  value={configTrackingMode}
                  onChange={(e) =>
                    setConfigTrackingMode(
                      e.target.value as "TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED"
                    )
                  }
                  className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-xs bg-[var(--ip-surface)] text-[var(--ip-text)] font-medium focus:ring-2 focus:ring-[#833AB4]/20 outline-none"
                >
                  <option value="TRACK_QUANTITY">Track Quantity (Active Stock Deductions)</option>
                  <option value="MADE_TO_ORDER">Made to Order (Produced on Confirmation)</option>
                  <option value="NOT_TRACKED">Not Tracked (Unlimited / Digital)</option>
                </select>
              </div>

              {/* Track Quantity Settings */}
              {configTrackingMode === "TRACK_QUANTITY" && (
                <>
                  {/* Low Stock Alert Threshold */}
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                      Low-Stock Alert Threshold
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={configThreshold}
                      onChange={(e) => setConfigThreshold(Math.max(0, parseInt(e.target.value) || 0))}
                      className="w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm bg-[var(--ip-surface)] text-[var(--ip-text)] focus:ring-2 focus:ring-[#833AB4]/20 outline-none"
                    />
                    <span className="text-[11px] text-[var(--ip-text-muted)] mt-1 block">
                      Triggers low stock badge when available units fall to or below this count.
                    </span>
                  </div>

                  {/* Allow Backorders Toggle */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
                    <div>
                      <span className="text-xs font-semibold text-[var(--ip-text)] block">
                        Allow Backorders
                      </span>
                      <span className="text-[11px] text-[var(--ip-text-secondary)]">
                        Allow customers to place orders even when available stock is 0.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={configBackorders}
                      onChange={(e) => setConfigBackorders(e.target.checked)}
                      className="w-4 h-4 text-[#833AB4] rounded border-[var(--ip-border)] focus:ring-[#833AB4]/20"
                    />
                  </div>
                </>
              )}

              {/* Made-to-Order Settings */}
              {configTrackingMode === "MADE_TO_ORDER" && (
                <div className="space-y-3 pt-1 border-t border-[var(--ip-border)]">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                        Production Duration (Days) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="365"
                        value={configMtoDuration}
                        onChange={(e) => setConfigMtoDuration(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-full px-3 py-1.5 border border-[var(--ip-border)] rounded-lg text-xs bg-[var(--ip-surface)] text-[var(--ip-text)] font-bold focus:ring-2 focus:ring-[#833AB4]/20 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                        Preparation Buffer (Days)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="180"
                        value={configMtoBuffer}
                        onChange={(e) => setConfigMtoBuffer(Math.max(0, parseInt(e.target.value) || 0))}
                        className="w-full px-3 py-1.5 border border-[var(--ip-border)] rounded-lg text-xs bg-[var(--ip-surface)] text-[var(--ip-text)] font-bold focus:ring-2 focus:ring-[#833AB4]/20 outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 p-2.5 rounded-xl bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
                    <label className="flex items-center space-x-2 text-[var(--ip-text-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={configMtoWeekends}
                        onChange={(e) => setConfigMtoWeekends(e.target.checked)}
                        className="w-3.5 h-3.5 text-[#833AB4] rounded border-[var(--ip-border)] focus:ring-[#833AB4]/20"
                      />
                      <span className="text-[11px] font-medium">Count weekends as working days</span>
                    </label>

                    <label className="flex items-center space-x-2 text-[var(--ip-text-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={configMtoApproval}
                        onChange={(e) => setConfigMtoApproval(e.target.checked)}
                        className="w-3.5 h-3.5 text-[#833AB4] rounded border-[var(--ip-border)] focus:ring-[#833AB4]/20"
                      />
                      <span className="text-[11px] font-medium">Requires seller approval before production</span>
                    </label>

                    <label className="flex items-center space-x-2 text-[var(--ip-text-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={configMtoAccepting}
                        onChange={(e) => setConfigMtoAccepting(e.target.checked)}
                        className="w-3.5 h-3.5 text-[#833AB4] rounded border-[var(--ip-border)] focus:ring-[#833AB4]/20"
                      />
                      <span className="text-[11px] font-medium">Currently accepting new orders</span>
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ip-text-secondary)] mb-1">
                      Production Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="e.g., Sourced on demand; dispatched via express courier once quality checked."
                      value={configMtoNotes}
                      onChange={(e) => setConfigMtoNotes(e.target.value)}
                      className="w-full px-3 py-1.5 border border-[var(--ip-border)] rounded-lg text-xs bg-[var(--ip-surface)] text-[var(--ip-text)] focus:ring-2 focus:ring-[#833AB4]/20 outline-none resize-none"
                    />
                  </div>

                  {/* Live Modal Estimate Preview */}
                  {modalMtoEstimate && (
                    <div className="p-3 rounded-xl bg-[var(--ip-lavender)]/70 border border-[#833AB4]/25 text-xs space-y-1.5">
                      <div className="flex justify-between items-center font-bold text-indigo-900">
                        <span>Fulfillment Timeline (Estimate)</span>
                        <span className="text-[10px] font-normal text-[#833AB4]">{modalMtoEstimate.timezone}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                        <div className="p-1.5 bg-[var(--ip-surface)] rounded border border-indigo-100">
                          <span className="text-[9px] text-[var(--ip-text-muted)] block uppercase font-bold">Prod. Complete</span>
                          <strong className="text-indigo-950">
                            {formatDateInTimezone(new Date(modalMtoEstimate.estimatedProductionCompletion), modalMtoEstimate.timezone)}
                          </strong>
                        </div>
                        <div className="p-1.5 bg-[var(--ip-surface)] rounded border border-indigo-100">
                          <span className="text-[9px] text-[var(--ip-text-muted)] block uppercase font-bold">Dispatch</span>
                          <strong className="text-emerald-700">
                            {formatDateInTimezone(new Date(modalMtoEstimate.estimatedDispatch), modalMtoEstimate.timezone)}
                          </strong>
                        </div>
                      </div>
                      <p className="text-[10px] text-indigo-800/80 italic pt-0.5">
                        * {modalMtoEstimate.deliveryDisclaimer}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-[var(--ip-divider)]">
              <button
                type="button"
                disabled={isSubmittingConfig}
                onClick={() => setConfiguringItem(null)}
                className="px-4 py-2 border border-[var(--ip-border)] rounded-lg text-xs font-semibold text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingConfig}
                onClick={handleSubmitConfigure}
                className="px-4 py-2 bg-[#833AB4] hover:bg-[#712F9D] text-white rounded-lg text-xs font-semibold shadow-xs transition disabled:opacity-50"
              >
                {isSubmittingConfig ? "Saving..." : "Save Configuration"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 3: Movement History Ledger Drawer / Modal
      ========================================================================= */}
      {historyItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] max-w-2xl w-full p-6 shadow-xl animate-in fade-in zoom-in-95 duration-150 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ip-divider)]">
              <div>
                <h3 className="text-lg font-bold text-[var(--ip-text)]">
                  Stock Movement History
                </h3>
                <p className="text-xs text-[var(--ip-text-secondary)] mt-0.5">
                  Audit ledger for {historyItem.product.name}{" "}
                  {historyItem.variant && `(${historyItem.variant.sku})`}
                </p>
              </div>
              <button
                onClick={() => setHistoryItem(null)}
                className="text-[var(--ip-text-muted)] hover:text-[var(--ip-text-secondary)] p-1 rounded-lg"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Movement Ledger Table */}
            <div className="flex-1 overflow-y-auto my-4 border border-[var(--ip-border)] rounded-xl">
              <table className="min-w-full divide-y divide-[var(--ip-divider)] text-left text-xs">
                <thead className="bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] font-semibold sticky top-0 uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3 text-right">Change</th>
                    <th className="py-2.5 px-3 text-right">Balance</th>
                    <th className="py-2.5 px-3">Reason / Reference</th>
                    <th className="py-2.5 px-3">User</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ip-divider)]">
                  {loadingMovements ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[var(--ip-text-muted)]">
                        Loading movement history...
                      </td>
                    </tr>
                  ) : movements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[var(--ip-text-muted)]">
                        No movement history recorded yet for this item.
                      </td>
                    </tr>
                  ) : (
                    movements.map((m) => {
                      const isPositive = m.quantity > 0;
                      const isNegative = m.quantity < 0;

                      return (
                        <tr key={m.id} className="hover:bg-[var(--ip-bg-secondary)]">
                          <td className="py-2 px-3 text-[var(--ip-text-secondary)] font-mono text-[11px] whitespace-nowrap">
                            {new Date(m.createdAt).toLocaleDateString()}{" "}
                            {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                m.movementType === "STOCK_ADDED" || m.movementType === "RETURNED" || m.movementType === "INITIAL_STOCK"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : m.movementType === "STOCK_REMOVED" || m.movementType === "DAMAGED"
                                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                                  : m.movementType === "MANUAL_ADJUSTMENT"
                                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                                  : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] border border-[var(--ip-border)]"
                              }`}
                            >
                              {m.movementType.replace(/_/g, " ")}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold">
                            <span
                              className={
                                isPositive
                                  ? "text-emerald-600"
                                  : isNegative
                                  ? "text-rose-600"
                                  : "text-[var(--ip-text-secondary)]"
                              }
                            >
                              {isPositive ? `+${m.quantity}` : m.quantity}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-[var(--ip-text-secondary)] whitespace-nowrap">
                            {m.previousQuantity} →{" "}
                            <strong className="text-[var(--ip-text)]">{m.newQuantity}</strong>
                          </td>
                          <td className="py-2 px-3 text-[var(--ip-text-secondary)] text-[11px] max-w-[200px] truncate">
                            <span>{m.note || "—"}</span>
                            {m.referenceId && (
                              <span className="block text-[10px] text-[var(--ip-text-muted)] font-mono">
                                Ref: {m.referenceId}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-[var(--ip-text-secondary)] text-[11px] whitespace-nowrap">
                            {m.performer?.name || m.performer?.email || (m.performedBy ? "Admin" : "System")}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-2 border-t border-[var(--ip-divider)]">
              <button
                type="button"
                onClick={() => setHistoryItem(null)}
                className="px-4 py-2 bg-[var(--ip-bg-secondary)] hover:bg-[var(--ip-border)] text-[var(--ip-text)] rounded-lg text-xs font-semibold transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
