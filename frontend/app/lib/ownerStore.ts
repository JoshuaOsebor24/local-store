import { apiRequest, getApiBase } from "./apiBase";
import { getAuthToken } from "./auth";
import { logDevFailure, logDevInfo, logDevStart, logDevSuccess } from "./devLogger";

export type OwnerStore = {
  id: number;
  store_name: string;
  category?: string | null;
  address?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  phone_number?: string | null;
  verified?: boolean;
  subscription_tier?: number | null;
  image_url?: string | null;
  header_images?: Array<string | null> | null;
  description?: string | null;
};

type FetchOwnerStoresOptions = {
  apiBase?: string;
  reason?: string;
  signal?: AbortSignal;
  token?: string | null;
};

export async function fetchOwnerStores({
  apiBase = getApiBase(),
  reason = "unknown",
  signal,
  token,
}: FetchOwnerStoresOptions = {}) {
  const authToken = token ?? getAuthToken();

  if (!authToken) {
    logDevInfo("store", "owner fetch skipped", {
      reason,
      cause: "missing-auth-token",
    });
    return {
      status: "unauthenticated" as const,
      stores: [] as OwnerStore[],
    };
  }

  try {
    const requestPath = "/stores/owner/me";
    logDevStart("store", "owner fetch", {
      reason,
      apiBase,
      requestUrl: `${apiBase}${requestPath}`,
    });

    const result = await apiRequest<{
      message?: string;
      stores?: OwnerStore[];
    }>(requestPath, {
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
      requestKind: "profile",
      signal,
    });

    const storeCount =
      result.success && Array.isArray(result.data?.stores) ? result.data.stores.length : 0;

    logDevInfo("store", "owner fetch response", {
      reason,
      apiBase,
      requestUrl: result.url,
      status: result.status,
      ok: result.success,
      storeCount,
      message: result.success ? result.data?.message || null : result.error,
    });

    if (result.success) {
      return {
        status: "ok" as const,
        stores: Array.isArray(result.data?.stores) ? result.data.stores : [],
      };
    }

    if (
      result.status === 404 &&
      result.error === "No stores found for this owner"
    ) {
      logDevSuccess("store", "owner fetch", {
        reason,
        requestUrl: result.url,
        status: result.status,
        storeCount: 0,
      });
      return {
        status: "no-store" as const,
        stores: [] as OwnerStore[],
      };
    }

    if (result.status === 401 || result.status === 403) {
      logDevInfo("store", "owner fetch unauthenticated", {
        reason,
        requestUrl: result.url,
        status: result.status,
      });
      return {
        status: "unauthenticated" as const,
        stores: [] as OwnerStore[],
      };
    }

    throw new Error(result.error || "Failed to fetch owner stores");
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }

    logDevFailure("store", "owner fetch", error, {
      reason,
      apiBase,
      requestUrl: `${apiBase}/stores/owner/me`,
    });

    throw error instanceof Error
      ? error
      : new Error("Failed to fetch owner stores");
  }
}
