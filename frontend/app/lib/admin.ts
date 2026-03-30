"use client";

import { getApiBase, getApiBaseCandidates } from "./apiBase";
import { readStoredToken } from "./session";

export type AdminDashboardStats = {
  total_users: number;
  total_pro_users: number;
  total_store_owners: number;
  total_stores: number;
  total_products: number;
  total_chats: number;
};

export type AdminUser = {
  id: number;
  name: string;
  email: string;
  role: string;
  is_admin: boolean;
  premium_status: boolean;
  created_at: string;
};

export type AdminStore = {
  id: number;
  owner_id: number | null;
  store_name: string;
  owner_name: string | null;
  owner_email: string | null;
  category: string | null;
  verified: boolean;
  is_suspended: boolean;
  product_count: number;
  created_at: string;
};

export type AdminProductVariant = {
  id: number;
  variant_name: string | null;
  price: number | string | null;
  stock_quantity: number | string | null;
  in_stock: boolean;
};

export type AdminProduct = {
  id: number;
  store_id: number;
  product_name: string;
  store_name: string;
  created_at: string;
  variants: AdminProductVariant[];
};

export type AdminChat = {
  id: number;
  user_id: number;
  user_name: string;
  user_email: string;
  store_id: number;
  store_name: string;
  last_message: string | null;
  last_message_at: string | null;
  timestamp: string;
  message_count: number;
};

type AdminRequestOptions = {
  apiBase?: string;
  signal?: AbortSignal;
  token?: string | null;
};

function getAuthToken(token?: string | null) {
  return token ?? readStoredToken();
}

function readMessage(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== "object") {
    return fallback;
  }

  const message = (payload as { message?: unknown }).message;
  return typeof message === "string" && message.trim() ? message : fallback;
}

function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

function isJsonResponse(response: Response) {
  const contentType = response.headers.get("content-type") || "";
  return contentType.toLowerCase().includes("json");
}

function isTerminalStatus(status: number) {
  return status === 400 || status === 401 || status === 403 || status === 404 || status === 409 || status === 422;
}

function buildHeaders(token?: string | null, includeJson = false) {
  const authToken = getAuthToken(token);

  if (!authToken) {
    throw new Error("You need to log in first.");
  }

  return {
    Authorization: `Bearer ${authToken}`,
    ...(includeJson ? { "Content-Type": "application/json" } : {}),
  };
}

async function requestWithAdminApiFallback(
  path: string,
  {
    apiBase = getApiBase(),
    signal,
    method,
    headers,
    body,
  }: {
    apiBase?: string;
    signal?: AbortSignal;
    method?: string;
    headers?: HeadersInit;
    body?: BodyInit;
  } = {},
) {
  let lastJsonResponse: Response | null = null;
  let lastError: Error | null = null;

  for (const candidateApiBase of getApiBaseCandidates()) {
    try {
      const response = await fetch(`${candidateApiBase}${path}`, {
        method,
        headers,
        body,
        cache: "no-store",
        signal,
      });

      if (!isJsonResponse(response)) {
        const responseText = await response.text().catch(() => "");
        const routeLabel = `${method || "GET"} ${path}`;

        lastError = new Error(
          response.status === 404 || responseText.includes("Cannot ")
            ? `The running backend is missing ${routeLabel}. Restart the API server so it picks up the latest admin routes.`
            : `The backend response from ${candidateApiBase} was not JSON. Restart the API server and try again.`,
        );
        continue;
      }

      if (response.ok || isTerminalStatus(response.status)) {
        return response;
      }

      lastJsonResponse = response;
    } catch (error) {
      if (isAbortError(error)) {
        throw error;
      }

      lastError = error instanceof Error ? error : new Error("Request failed.");
    }
  }

  if (lastJsonResponse) {
    return lastJsonResponse;
  }

  throw lastError ?? new Error("Could not reach the admin API.");
}

async function parseResponse<T>(response: Response, fallback: string) {
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(readMessage(payload, fallback));
  }

  return payload as T;
}

export async function fetchAdminStats({
  apiBase = getApiBase(),
  signal,
  token,
}: AdminRequestOptions = {}) {
  const response = await requestWithAdminApiFallback("/admin/stats", {
    apiBase,
    signal,
    headers: buildHeaders(token),
  });

  const payload = await parseResponse<{ stats?: AdminDashboardStats }>(
    response,
    "Could not load dashboard stats.",
  );

  if (!payload.stats) {
    throw new Error("Dashboard stats are unavailable.");
  }

  return payload.stats;
}

export async function fetchAdminUsers({
  apiBase = getApiBase(),
  signal,
  token,
}: AdminRequestOptions = {}) {
  const response = await requestWithAdminApiFallback("/admin/users", {
    apiBase,
    signal,
    headers: buildHeaders(token),
  });

  const payload = await parseResponse<{ users?: AdminUser[] }>(
    response,
    "Could not load users.",
  );

  return Array.isArray(payload.users) ? payload.users : [];
}

export async function fetchAdminStores({
  apiBase = getApiBase(),
  signal,
  token,
}: AdminRequestOptions = {}) {
  const response = await requestWithAdminApiFallback("/admin/stores", {
    apiBase,
    signal,
    headers: buildHeaders(token),
  });

  const payload = await parseResponse<{ stores?: AdminStore[] }>(
    response,
    "Could not load stores.",
  );

  return Array.isArray(payload.stores) ? payload.stores : [];
}

export async function updateAdminStoreVerification(
  storeId: number,
  verified: boolean,
  { apiBase = getApiBase(), signal, token }: AdminRequestOptions = {},
) {
  const response = await requestWithAdminApiFallback(`/admin/stores/${storeId}/verify`, {
    apiBase,
    signal,
    method: "PATCH",
    headers: buildHeaders(token, true),
    body: JSON.stringify({ verified }),
  });

  const payload = await parseResponse<{ store?: Partial<AdminStore> }>(
    response,
    "Could not update store verification.",
  );

  return payload.store ?? null;
}

export async function updateAdminStoreStatus(
  storeId: number,
  isSuspended: boolean,
  { apiBase = getApiBase(), signal, token }: AdminRequestOptions = {},
) {
  const response = await requestWithAdminApiFallback(`/admin/stores/${storeId}/status`, {
    apiBase,
    signal,
    method: "PATCH",
    headers: buildHeaders(token, true),
    body: JSON.stringify({ is_suspended: isSuspended }),
  });

  const payload = await parseResponse<{ store?: Partial<AdminStore> }>(
    response,
    "Could not update store status.",
  );

  return payload.store ?? null;
}

export async function deleteAdminStore(
  storeId: number,
  { apiBase = getApiBase(), signal, token }: AdminRequestOptions = {},
) {
  const response = await requestWithAdminApiFallback(`/admin/stores/${storeId}`, {
    apiBase,
    signal,
    method: "DELETE",
    headers: buildHeaders(token),
  });

  await parseResponse(response, "Could not delete store.");
}

export async function fetchAdminProducts({
  apiBase = getApiBase(),
  signal,
  token,
}: AdminRequestOptions = {}) {
  const response = await requestWithAdminApiFallback("/admin/products", {
    apiBase,
    signal,
    headers: buildHeaders(token),
  });

  const payload = await parseResponse<{ products?: AdminProduct[] }>(
    response,
    "Could not load products.",
  );

  return Array.isArray(payload.products) ? payload.products : [];
}

export async function deleteAdminProduct(
  productId: number,
  { apiBase = getApiBase(), signal, token }: AdminRequestOptions = {},
) {
  const response = await requestWithAdminApiFallback(`/admin/products/${productId}`, {
    apiBase,
    signal,
    method: "DELETE",
    headers: buildHeaders(token),
  });

  await parseResponse(response, "Could not delete product.");
}

export async function fetchAdminChats({
  apiBase = getApiBase(),
  signal,
  token,
}: AdminRequestOptions = {}) {
  const response = await requestWithAdminApiFallback("/admin/chats", {
    apiBase,
    signal,
    headers: buildHeaders(token),
  });

  const payload = await parseResponse<{ chats?: AdminChat[] }>(
    response,
    "Could not load chats.",
  );

  return Array.isArray(payload.chats) ? payload.chats : [];
}
