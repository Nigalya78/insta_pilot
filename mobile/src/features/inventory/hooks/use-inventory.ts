import { useMemo } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from "@tanstack/react-query";
import {
  inventoryFeatureApi,
  ListInventoryParams,
  ListMovementsParams,
  StockAdjustmentPayload,
} from "../services/inventory-api";
import { InventoryListItem, InventoryMovementItem } from "../types";

export function useInventorySummary(slug: string | undefined) {
  return useQuery({
    queryKey: ["mobile_inventory_summary", slug],
    queryFn: () => inventoryFeatureApi.getSummary(slug!),
    enabled: !!slug,
  });
}

export function useInfiniteInventory(
  slug: string | undefined,
  params: Omit<ListInventoryParams, "page" | "limit">
) {
  const query = useInfiniteQuery({
    queryKey: [
      "mobile_inventory",
      slug,
      params.search || "",
      params.trackingMode || "ALL",
      params.lowStock ?? false,
      params.outOfStock ?? false,
    ],
    queryFn: ({ pageParam }) =>
      inventoryFeatureApi.list(slug!, {
        ...params,
        page: pageParam,
        limit: 20,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const { page, totalPages } = lastPage.pagination;
      return page < totalPages ? page + 1 : undefined;
    },
    enabled: !!slug,
    placeholderData: keepPreviousData,
  });

  const items = useMemo(() => {
    const flat = query.data?.pages.flatMap((p) => p.items || []) || [];
    const seen = new Set<string>();
    const out: InventoryListItem[] = [];
    for (const item of flat) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        out.push(item);
      }
    }
    return out;
  }, [query.data]);

  return {
    ...query,
    items,
  };
}

export function useInfiniteInventoryMovements(
  slug: string | undefined,
  params: Omit<ListMovementsParams, "page" | "limit">
) {
  const query = useInfiniteQuery({
    queryKey: [
      "mobile_inventory_movements",
      slug,
      params.movementType || "ALL",
      params.productId || "",
      params.inventoryId || "",
    ],
    queryFn: ({ pageParam }) =>
      inventoryFeatureApi.getMovements(slug!, {
        ...params,
        page: pageParam,
        limit: 25,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const { page, totalPages } = lastPage.pagination;
      return page < totalPages ? page + 1 : undefined;
    },
    enabled: !!slug,
    placeholderData: keepPreviousData,
  });

  const movements = useMemo(() => {
    const flat = query.data?.pages.flatMap((p) => p.movements || []) || [];
    const seen = new Set<string>();
    const out: InventoryMovementItem[] = [];
    for (const m of flat) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        out.push(m);
      }
    }
    return out;
  }, [query.data]);

  return {
    ...query,
    movements,
  };
}

export function useInventoryAlerts(slug: string | undefined, status: string = "ACTIVE") {
  return useQuery({
    queryKey: ["mobile_inventory_alerts", slug, status],
    queryFn: () => inventoryFeatureApi.getAlerts(slug!, { status, limit: 50 }),
    enabled: !!slug,
  });
}

export function useAdjustStockMutation(slug: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: StockAdjustmentPayload) =>
      inventoryFeatureApi.adjustStock(slug!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mobile_inventory", slug] });
      queryClient.invalidateQueries({ queryKey: ["mobile_inventory_summary", slug] });
      queryClient.invalidateQueries({ queryKey: ["mobile_inventory_movements", slug] });
      queryClient.invalidateQueries({ queryKey: ["mobile_inventory_alerts", slug] });
      queryClient.invalidateQueries({ queryKey: ["mobile_products", slug] });
      queryClient.invalidateQueries({ queryKey: ["mobile_product_detail", slug] });
    },
  });
}
