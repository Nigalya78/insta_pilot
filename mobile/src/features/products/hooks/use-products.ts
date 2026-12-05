import { useMemo } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from "@tanstack/react-query";
import {
  productsFeatureApi,
  CreateProductPayload,
  UpdateProductPayload,
} from "../services/products-api";
import { ProductItem, ProductStatus } from "../types";

export function formatProductPriceRange(product: ProductItem): string {
  const prices = (product.variants || [])
    .map((v) => parseFloat(v.price))
    .filter((n) => !isNaN(n));

  if (prices.length === 0) return "₹0";
  const min = Math.min(...prices);
  const max = Math.max(...prices);

  if (min === max) {
    return `₹${min.toLocaleString("en-IN")}`;
  }
  return `₹${min.toLocaleString("en-IN")} – ₹${max.toLocaleString("en-IN")}`;
}

export function getProductStockSummary(product: ProductItem): {
  label: string;
  tone: "in_stock" | "low_stock" | "out_of_stock" | "mto" | "untracked";
} {
  const variants = product.variants || [];
  const inventories = variants
    .map((v) => v.inventory)
    .filter((inv): inv is NonNullable<typeof inv> => !!inv);

  if (inventories.length === 0 && product.inventory?.length) {
    inventories.push(...product.inventory);
  }

  if (inventories.length === 0) {
    return { label: "Untracked", tone: "untracked" };
  }

  const hasTracked = inventories.some((i) => i.trackingMode === "TRACK_QUANTITY");
  if (!hasTracked) {
    const hasMto = inventories.some((i) => i.trackingMode === "MADE_TO_ORDER");
    return hasMto
      ? { label: "Made to Order", tone: "mto" }
      : { label: "Untracked", tone: "untracked" };
  }

  const tracked = inventories.filter((i) => i.trackingMode === "TRACK_QUANTITY");
  const totalAvailable = tracked.reduce(
    (sum, i) => sum + Math.max(0, i.physicalQuantity - i.reservedQuantity),
    0
  );
  const anyLow = tracked.some((i) => {
    const avail = Math.max(0, i.physicalQuantity - i.reservedQuantity);
    const thresh = i.lowStockThreshold ?? 5;
    return avail > 0 && avail <= thresh;
  });

  if (totalAvailable <= 0) {
    return { label: "Out of stock", tone: "out_of_stock" };
  }
  if (anyLow) {
    return { label: `${totalAvailable} left (Low)`, tone: "low_stock" };
  }
  return { label: `${totalAvailable} available`, tone: "in_stock" };
}

export function deduplicateProducts(items: ProductItem[]): ProductItem[] {
  const seen = new Set<string>();
  const out: ProductItem[] = [];
  for (const item of items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

export function useInfiniteProducts(
  slug: string | undefined,
  options: {
    search?: string;
    category?: string;
    status?: ProductStatus | "ALL";
  }
) {
  const { search = "", category = "ALL", status = "ALL" } = options;

  const query = useInfiniteQuery({
    queryKey: ["mobile_products", slug, search, category, status],
    queryFn: ({ pageParam }) =>
      productsFeatureApi.list(slug!, {
        search: search.trim() || undefined,
        category: category !== "ALL" ? category : undefined,
        status: status !== "ALL" ? status : undefined,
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

  const products = useMemo(() => {
    const flat = query.data?.pages.flatMap((p) => p.products) || [];
    return deduplicateProducts(flat);
  }, [query.data]);

  const totalCount = query.data?.pages[0]?.pagination?.total ?? products.length;

  return {
    ...query,
    products,
    totalCount,
  };
}

export function useProductDetail(slug: string | undefined, productId: string | undefined) {
  return useQuery({
    queryKey: ["mobile_product_detail", slug, productId],
    queryFn: () => productsFeatureApi.getById(slug!, productId!),
    enabled: !!slug && !!productId,
  });
}

export function useCreateProduct(slug: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateProductPayload) =>
      productsFeatureApi.create(slug!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mobile_products", slug] });
      queryClient.invalidateQueries({ queryKey: ["mobile_inventory", slug] });
      queryClient.invalidateQueries({ queryKey: ["mobile_inventory_summary", slug] });
    },
  });
}

export function useUpdateProduct(slug: string | undefined, productId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateProductPayload) =>
      productsFeatureApi.update(slug!, productId!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mobile_products", slug] });
      queryClient.invalidateQueries({ queryKey: ["mobile_product_detail", slug, productId] });
      queryClient.invalidateQueries({ queryKey: ["mobile_inventory", slug] });
      queryClient.invalidateQueries({ queryKey: ["mobile_inventory_summary", slug] });
    },
  });
}

export function useArchiveProduct(slug: string | undefined, productId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => productsFeatureApi.archive(slug!, productId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mobile_products", slug] });
      queryClient.invalidateQueries({ queryKey: ["mobile_product_detail", slug, productId] });
    },
  });
}
