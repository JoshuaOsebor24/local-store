"use client";

import {
  fetchStoreDetailsById,
  fetchStoreProductsById,
  prefetchStoreDetails,
  prefetchStorePageData,
  prefetchStoreProducts,
  storeDetailsCache,
  storeProductsCache,
} from "./storePageData";

export const storesCache = {
  details: storeDetailsCache,
  products: storeProductsCache,
};

export async function getStoreById(
  id: string | number,
  options?: {
    apiBase?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
  },
) {
  return fetchStoreDetailsById(id, options);
}

export async function getStoreProducts(
  id: string | number,
  options?: {
    apiBase?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
  },
) {
  return fetchStoreProductsById(id, options);
}

export {
  prefetchStoreDetails,
  prefetchStoreProducts,
  prefetchStorePageData,
};
