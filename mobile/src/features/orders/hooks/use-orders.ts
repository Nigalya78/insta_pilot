import { useMemo } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from "@tanstack/react-query";
import {
  ordersFeatureApi,
  CreateOrderPayload,
} from "../services/orders-api";
import {
  OrderListItem,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "../types";

export function useInfiniteOrders(
  slug: string | undefined,
  options: {
    search?: string;
    status?: OrderStatus | "ALL";
    paymentStatus?: PaymentStatus | "ALL";
  }
) {
  const { search = "", status = "ALL", paymentStatus = "ALL" } = options;

  const query = useInfiniteQuery({
    queryKey: ["mobile_orders", slug, search, status, paymentStatus],
    queryFn: ({ pageParam }) =>
      ordersFeatureApi.list(slug!, {
        search: search.trim() || undefined,
        status: status !== "ALL" ? status : undefined,
        paymentStatus: paymentStatus !== "ALL" ? paymentStatus : undefined,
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

  const orders = useMemo(() => {
    const flat = query.data?.pages.flatMap((p) => p.orders) || [];
    const seen = new Set<string>();
    const out: OrderListItem[] = [];
    for (const o of flat) {
      if (!seen.has(o.id)) {
        seen.add(o.id);
        out.push(o);
      }
    }
    return out;
  }, [query.data]);

  const totalCount = query.data?.pages[0]?.pagination?.total ?? orders.length;

  return {
    ...query,
    orders,
    totalCount,
  };
}

export function useOrderDetail(slug: string | undefined, orderId: string | undefined) {
  return useQuery({
    queryKey: ["mobile_order_detail", slug, orderId],
    queryFn: () => ordersFeatureApi.getById(slug!, orderId!),
    enabled: !!slug && !!orderId,
  });
}

export function useOrderTransitions(slug: string | undefined, orderId: string | undefined) {
  return useQuery({
    queryKey: ["mobile_order_transitions", slug, orderId],
    queryFn: () => ordersFeatureApi.getAllowedTransitions(slug!, orderId!),
    enabled: !!slug && !!orderId,
  });
}

export function useOrderPayments(slug: string | undefined, orderId: string | undefined) {
  return useQuery({
    queryKey: ["mobile_order_payments", slug, orderId],
    queryFn: () => ordersFeatureApi.getPayments(slug!, orderId!),
    enabled: !!slug && !!orderId,
  });
}

export function useTransitionOrder(slug: string | undefined, orderId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      targetStatus,
      reason,
      note,
    }: {
      targetStatus: OrderStatus;
      reason?: string;
      note?: string;
    }) => ordersFeatureApi.transitionStatus(slug!, orderId!, targetStatus, { reason, note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mobile_order_detail", slug, orderId] });
      queryClient.invalidateQueries({ queryKey: ["mobile_order_transitions", slug, orderId] });
      queryClient.invalidateQueries({ queryKey: ["mobile_orders", slug] });
      queryClient.invalidateQueries({ queryKey: ["dashboard_summary", slug] });
      queryClient.invalidateQueries({ queryKey: ["mobile_inventory", slug] });
    },
  });
}

export function useRecordPayment(slug: string | undefined, orderId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
      amount: string;
      paymentMethod: PaymentMethod;
      transactionReference?: string | null;
      note?: string | null;
    }) => ordersFeatureApi.recordPayment(slug!, orderId!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mobile_order_detail", slug, orderId] });
      queryClient.invalidateQueries({ queryKey: ["mobile_order_payments", slug, orderId] });
      queryClient.invalidateQueries({ queryKey: ["mobile_orders", slug] });
      queryClient.invalidateQueries({ queryKey: ["dashboard_summary", slug] });
    },
  });
}

export function useRecordRefund(slug: string | undefined, orderId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      paymentId,
      amount,
      reason,
      refundReference,
    }: {
      paymentId: string;
      amount: string;
      reason: string;
      refundReference?: string | null;
    }) =>
      ordersFeatureApi.recordRefund(slug!, orderId!, paymentId, {
        amount,
        reason,
        refundReference,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mobile_order_detail", slug, orderId] });
      queryClient.invalidateQueries({ queryKey: ["mobile_order_payments", slug, orderId] });
      queryClient.invalidateQueries({ queryKey: ["mobile_orders", slug] });
      queryClient.invalidateQueries({ queryKey: ["dashboard_summary", slug] });
    },
  });
}

export function useCreateOrder(slug: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateOrderPayload) =>
      ordersFeatureApi.createOrder(slug!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mobile_orders", slug] });
      queryClient.invalidateQueries({ queryKey: ["dashboard_summary", slug] });
      queryClient.invalidateQueries({ queryKey: ["mobile_inventory", slug] });
      queryClient.invalidateQueries({ queryKey: ["mobile_customers", slug] });
    },
  });
}
