import { apiClient, ApiError, getApiBaseUrl } from "../../../services/api/client";
import { getAuthToken } from "../../../services/storage/secure-store";
import {
  ListProductsParams,
  ListProductsResponse,
  ProductImageItem,
  ProductItem,
} from "../types";

export interface UpsertVariantPayload {
  id?: string;
  sku: string;
  variantName: string;
  options: Record<string, unknown>;
  price: string;
  compareAtPrice?: string | null;
  costPrice?: string | null;
  isActive?: boolean;
  inventory?: {
    trackingMode: "TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED";
    physicalQuantity: number;
    lowStockThreshold?: number | null;
  };
}

export interface CreateProductPayload {
  name: string;
  category: string;
  description?: string | null;
  status: "ACTIVE" | "DRAFT" | "ARCHIVED";
  variants: UpsertVariantPayload[];
}

export interface UpdateProductPayload {
  name?: string;
  category?: string;
  description?: string | null;
  status?: "ACTIVE" | "DRAFT" | "ARCHIVED";
  variants?: UpsertVariantPayload[];
}

export const productsFeatureApi = {
  list: (slug: string, params?: ListProductsParams) =>
    apiClient<ListProductsResponse>(`/api/workspaces/${slug}/products`, {
      method: "GET",
      params: params as Record<string, string | number | boolean | undefined>,
    }),

  getById: (slug: string, productId: string) =>
    apiClient<ProductItem>(`/api/workspaces/${slug}/products/${productId}`, {
      method: "GET",
    }),

  create: (slug: string, payload: CreateProductPayload) =>
    apiClient<{ message: string; product: ProductItem }>(
      `/api/workspaces/${slug}/products`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  update: (slug: string, productId: string, payload: UpdateProductPayload) =>
    apiClient<{ message: string; product: ProductItem }>(
      `/api/workspaces/${slug}/products/${productId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    ),

  archive: (slug: string, productId: string) =>
    apiClient<{ message: string; product: ProductItem }>(
      `/api/workspaces/${slug}/products/${productId}/archive`,
      {
        method: "POST",
      }
    ),

  uploadImage: async (
    slug: string,
    productId: string,
    file: { uri: string; name: string; type: string },
    isPrimary: boolean = false
  ): Promise<{ images: ProductImageItem[]; image: ProductImageItem }> => {
    const baseUrl = getApiBaseUrl();
    const token = await getAuthToken();

    const formData = new FormData();
    formData.append("file", {
      uri: file.uri,
      name: file.name || `product_${Date.now()}.jpg`,
      type: file.type || "image/jpeg",
    } as unknown as Blob);
    formData.append("isPrimary", isPrimary ? "true" : "false");

    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
      headers["Cookie"] = `authjs.session-token=${token}`;
    }

    const res = await fetch(
      `${baseUrl}/api/workspaces/${slug}/products/${productId}/images/upload`,
      {
        method: "POST",
        headers,
        body: formData,
      }
    );

    if (!res.ok) {
      let msg = "Image upload failed";
      try {
        const body = await res.json();
        msg = body.error || msg;
      } catch {
        // ignore parse error
      }
      throw new ApiError(msg, res.status);
    }

    return res.json();
  },

  setPrimaryImage: (slug: string, productId: string, imageId: string) =>
    apiClient<{ images: ProductImageItem[] }>(
      `/api/workspaces/${slug}/products/${productId}/images/${imageId}`,
      {
        method: "PATCH",
        body: JSON.stringify({ isPrimary: true }),
      }
    ),

  reorderImages: (
    slug: string,
    productId: string,
    orders: Array<{ id: string; displayOrder: number }>
  ) =>
    apiClient<{ images: ProductImageItem[] }>(
      `/api/workspaces/${slug}/products/${productId}/images/reorder`,
      {
        method: "PUT",
        body: JSON.stringify({ orders }),
      }
    ),

  deleteImage: (slug: string, productId: string, imageId: string) =>
    apiClient<{ success: boolean }>(
      `/api/workspaces/${slug}/products/${productId}/images/${imageId}`,
      {
        method: "DELETE",
      }
    ),
};
