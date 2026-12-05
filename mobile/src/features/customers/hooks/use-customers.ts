import { useMemo } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from "@tanstack/react-query";
import { customersFeatureApi } from "../services/customers-api";
import { CustomerListItem } from "../types";

export function useInfiniteCustomers(
  slug: string | undefined,
  search: string = ""
) {
  const query = useInfiniteQuery({
    queryKey: ["mobile_customers", slug, search],
    queryFn: ({ pageParam }) =>
      customersFeatureApi.list(slug!, {
        search: search.trim() || undefined,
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

  const customers = useMemo(() => {
    const flat = query.data?.pages.flatMap((p) => p.customers) || [];
    const seen = new Set<string>();
    const out: CustomerListItem[] = [];
    for (const c of flat) {
      if (!seen.has(c.id)) {
        seen.add(c.id);
        out.push(c);
      }
    }
    return out;
  }, [query.data]);

  const totalCount = query.data?.pages[0]?.pagination?.total ?? customers.length;

  return {
    ...query,
    customers,
    totalCount,
  };
}

export function useCustomerDetail(
  slug: string | undefined,
  customerId: string | undefined
) {
  return useQuery({
    queryKey: ["mobile_customer_detail", slug, customerId],
    queryFn: () => customersFeatureApi.getById(slug!, customerId!),
    enabled: !!slug && !!customerId,
  });
}

export function useCustomerOrders(
  slug: string | undefined,
  customerId: string | undefined
) {
  return useQuery({
    queryKey: ["mobile_customer_orders", slug, customerId],
    queryFn: () => customersFeatureApi.getOrders(slug!, customerId!),
    enabled: !!slug && !!customerId,
  });
}

export function useCreateCustomer(slug: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
      name: string;
      phone?: string | null;
      email?: string | null;
      notes?: string | null;
    }) => customersFeatureApi.create(slug!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mobile_customers", slug] });
    },
  });
}

export function useAddCustomerAddress(
  slug: string | undefined,
  customerId: string | undefined
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
      label?: string | null;
      fullName: string;
      phone: string;
      addressLine1: string;
      addressLine2?: string | null;
      city: string;
      state: string;
      pincode: string;
      country?: string;
      isDefault?: boolean;
    }) => customersFeatureApi.addAddress(slug!, customerId!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["mobile_customer_detail", slug, customerId],
      });
    },
  });
}
