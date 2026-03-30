"use client";

import { apiRequest, getApiBase } from "./apiBase";
import { logDevFailure, logDevStart, logDevSuccess } from "./devLogger";
import type { ProductWithVariants, StoreData } from "../store/[id]/types";

type StoreDetailsResponse = {
  message?: string;
  store?: StoreData | null;
};

type StoreProductsResponse = {
  message?: string;
  products?: Array<{
    product_id: number;
    product_name: string;
    image_url: string | null;
    variants?: Array<{
      variant_id: number | null;
      variant_name: string | null;
      price: number | string | null;
    }>;
  }>;
};

export const storeDetailsCache = new Map<
  string,
  { apiBase: string; cachedAt: number; store: StoreData }
>();
export const storeProductsCache = new Map<
  string,
  { apiBase: string; cachedAt: number; products: ProductWithVariants[] }
>();

const storeDetailsInFlight = new Map<string, Promise<void>>();
const storeProductsInFlight = new Map<string, Promise<void>>();

export function buildStoreDetailsPath(storeId: string) {
  return `/stores/${encodeURIComponent(storeId)}`;
}

export function buildStoreProductsPath(storeId: string) {
  return `/products?store_id=${encodeURIComponent(storeId)}`;
}

export async function fetchStoreDetailsById(
  storeId: string | number,
  options?: {
    apiBase?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
  },
) {
  const requestPath = buildStoreDetailsPath(String(storeId));
  logDevStart("store", "fetch details", {
    requestUrl: `${getApiBase()}${requestPath}`,
    storeId: String(storeId),
  });
  const result = await apiRequest<StoreDetailsResponse>(requestPath, {
    requestKind: "store",
    signal: options?.signal,
    timeoutMs: options?.timeoutMs,
  });
  if (result.success) {
    logDevSuccess("store", "fetch details", {
      requestUrl: result.url,
      status: result.status,
      storeId: String(storeId),
    });
  } else {
    logDevFailure("store", "fetch details", result.error, {
      requestUrl: result.url,
      status: result.status,
      storeId: String(storeId),
    });
  }
  return result;
}

export async function fetchStoreProductsById(
  storeId: string | number,
  options?: {
    apiBase?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
  },
) {
  const requestPath = buildStoreProductsPath(String(storeId));
  logDevStart("store", "fetch products", {
    requestUrl: `${getApiBase()}${requestPath}`,
    storeId: String(storeId),
  });
  const result = await apiRequest<StoreProductsResponse>(requestPath, {
    requestKind: "store",
    signal: options?.signal,
    timeoutMs: options?.timeoutMs,
  });
  if (result.success) {
    logDevSuccess("store", "fetch products", {
      requestUrl: result.url,
      status: result.status,
      storeId: String(storeId),
    });
  } else {
    logDevFailure("store", "fetch products", result.error, {
      requestUrl: result.url,
      status: result.status,
      storeId: String(storeId),
    });
  }
  return result;
}

function normalizeProducts(
  payload: StoreProductsResponse | null | undefined,
): ProductWithVariants[] {
  if (!Array.isArray(payload?.products)) {
    return [];
  }

  return payload.products.map((product) => ({
    product_id: product.product_id,
    product_name: product.product_name,
    category: null,
    description: null,
    image_url: product.image_url,
    variants: Array.isArray(product.variants)
      ? product.variants.map((variant) => ({
          variant_id: variant.variant_id ?? null,
          variant_name: variant.variant_name ?? null,
          price: variant.price ?? null,
          stock_quantity: null,
          in_stock: null,
        }))
      : [],
  }));
}

export function prefetchStoreDetails(
  storeId: string | number,
  options?: { apiBase?: string },
) {
  const normalizedStoreId = String(storeId);

  if (!normalizedStoreId) {
    return Promise.resolve();
  }

  const existingRequest = storeDetailsInFlight.get(normalizedStoreId);
  if (existingRequest) {
    return existingRequest;
  }

  const apiBase = options?.apiBase || getApiBase();
  const request = apiRequest<StoreDetailsResponse>(buildStoreDetailsPath(normalizedStoreId), {
    requestKind: "store",
  })
    .then((result) => {
      if (!result.success || !result.data?.store) {
        return;
      }

      storeDetailsCache.set(normalizedStoreId, {
        cachedAt: Date.now(),
        apiBase,
        store: result.data.store,
      });
      logDevSuccess("store", "prefetch details", {
        storeId: normalizedStoreId,
        apiBase,
      });
    })
    .catch((error) => {
      logDevFailure("store", "prefetch details", error, {
        storeId: normalizedStoreId,
      });
    })
    .finally(() => {
      storeDetailsInFlight.delete(normalizedStoreId);
    });

  storeDetailsInFlight.set(normalizedStoreId, request);
  return request;
}

export function prefetchStoreProducts(
  storeId: string | number,
  options?: { apiBase?: string },
) {
  const normalizedStoreId = String(storeId);

  if (!normalizedStoreId) {
    return Promise.resolve();
  }

  const existingRequest = storeProductsInFlight.get(normalizedStoreId);
  if (existingRequest) {
    return existingRequest;
  }

  const apiBase = options?.apiBase || getApiBase();
  const request = apiRequest<StoreProductsResponse>(buildStoreProductsPath(normalizedStoreId), {
    requestKind: "store",
  })
    .then((result) => {
      if (!result.success) {
        return;
      }

      storeProductsCache.set(normalizedStoreId, {
        cachedAt: Date.now(),
        apiBase,
        products: normalizeProducts(result.data),
      });
      logDevSuccess("store", "prefetch products", {
        storeId: normalizedStoreId,
        apiBase,
      });
    })
    .catch((error) => {
      logDevFailure("store", "prefetch products", error, {
        storeId: normalizedStoreId,
      });
    })
    .finally(() => {
      storeProductsInFlight.delete(normalizedStoreId);
    });

  storeProductsInFlight.set(normalizedStoreId, request);
  return request;
}

export function prefetchStorePageData(
  storeId: string | number,
  options?: { apiBase?: string },
) {
  const normalizedStoreId = String(storeId);
  logDevStart("store", "prefetch", { storeId: normalizedStoreId });
  return Promise.allSettled([
    prefetchStoreDetails(normalizedStoreId, options),
    prefetchStoreProducts(normalizedStoreId, options),
  ]);
}
