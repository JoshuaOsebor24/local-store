"use client";

import {
  apiRequest,
  getApiBase,
  invalidateApiRequestCacheByPath,
} from "./apiBase";
import { logDevFailure, logDevStart, logDevSuccess } from "./devLogger";
import { readStoredUser } from "./session";

export const SAVED_STORES_CHANGED_EVENT = "neara:saved-stores-changed";

const STORAGE_PREFIX = "neara:saved-stores:v1";
const savedStoresMemoryCache = new Map<string, SavedStoreRecord[]>();

export type SavedStoreRecord = {
  id?: number;
  store_id: number;
  store_name: string;
  category?: string | null;
  address?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  phone_number?: string | null;
  verified?: boolean;
  subscription_tier?: number | null;
  image_url?: string | null;
  created_at?: string;
};

type SaveableStore = {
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
};

type FetchSavedStoresOptions = {
  apiBase?: string;
  token: string;
};

function buildStorageKey() {
  const user = readStoredUser();
  const userKey = user?.id
    ? `id:${user.id}`
    : user?.email?.trim()
      ? `email:${user.email.trim().toLowerCase()}`
      : "guest";

  return `${STORAGE_PREFIX}:${userKey}`;
}

function normalizeSavedStore(value: unknown): SavedStoreRecord | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const raw = value as Partial<SavedStoreRecord> & {
    store_id?: unknown;
  };
  const storeId =
    typeof raw.store_id === "number"
      ? raw.store_id
      : Number.parseInt(String(raw.store_id || ""), 10);

  if (!Number.isFinite(storeId) || typeof raw.store_name !== "string") {
    return null;
  }

  return {
    id: typeof raw.id === "number" ? raw.id : undefined,
    store_id: storeId,
    store_name: raw.store_name,
    category: typeof raw.category === "string" ? raw.category : null,
    address: typeof raw.address === "string" ? raw.address : null,
    latitude:
      typeof raw.latitude === "number" || typeof raw.latitude === "string"
        ? raw.latitude
        : null,
    longitude:
      typeof raw.longitude === "number" || typeof raw.longitude === "string"
        ? raw.longitude
        : null,
    phone_number: typeof raw.phone_number === "string" ? raw.phone_number : null,
    verified: typeof raw.verified === "boolean" ? raw.verified : false,
    subscription_tier:
      typeof raw.subscription_tier === "number" ? raw.subscription_tier : null,
    image_url: typeof raw.image_url === "string" ? raw.image_url : null,
    created_at: typeof raw.created_at === "string" ? raw.created_at : undefined,
  };
}

function sortSavedStores(stores: SavedStoreRecord[]) {
  return [...stores].sort((left, right) => {
    const leftTime = left.created_at ? new Date(left.created_at).getTime() : 0;
    const rightTime = right.created_at ? new Date(right.created_at).getTime() : 0;

    return rightTime - leftTime;
  });
}

function persistSavedStores(stores: SavedStoreRecord[]) {
  if (typeof window === "undefined") {
    return;
  }

  const storageKey = buildStorageKey();
  const sortedStores = sortSavedStores(stores);
  savedStoresMemoryCache.set(storageKey, sortedStores);
  window.localStorage.setItem(storageKey, JSON.stringify(sortedStores));
  window.dispatchEvent(new Event(SAVED_STORES_CHANGED_EVENT));
}

export function readStoredSavedStores() {
  if (typeof window === "undefined") {
    return [] as SavedStoreRecord[];
  }

  try {
    const storageKey = buildStorageKey();
    const memoryValue = savedStoresMemoryCache.get(storageKey);

    if (memoryValue) {
      return sortSavedStores(memoryValue);
    }

    const rawValue = window.localStorage.getItem(storageKey);

    if (!rawValue) {
      return [];
    }

    const parsed = JSON.parse(rawValue) as unknown;

    if (!Array.isArray(parsed)) {
      return [];
    }

    const normalizedStores = sortSavedStores(
      parsed
        .map((item) => normalizeSavedStore(item))
        .filter((item): item is SavedStoreRecord => item !== null),
    );
    savedStoresMemoryCache.set(storageKey, normalizedStores);
    return normalizedStores;
  } catch (error) {
    logDevFailure("saved", "local cache parse", error);
    return [];
  }
}

export function readStoredSavedStoreIds() {
  return new Set(readStoredSavedStores().map((store) => store.store_id));
}

export function isStoreSaved(storeId: number) {
  return readStoredSavedStoreIds().has(storeId);
}

export function createSavedStoreStub(store: SaveableStore): SavedStoreRecord {
  return {
    store_id: store.id,
    store_name: store.store_name,
    category: store.category ?? null,
    address: store.address ?? null,
    latitude: store.latitude ?? null,
    longitude: store.longitude ?? null,
    phone_number: store.phone_number ?? null,
    verified: Boolean(store.verified),
    subscription_tier: store.subscription_tier ?? null,
    image_url: store.image_url ?? null,
    created_at: new Date().toISOString(),
  };
}

export function upsertStoredSavedStore(store: SavedStoreRecord) {
  const currentStores = readStoredSavedStores();
  const nextStores = currentStores.filter((item) => item.store_id !== store.store_id);
  nextStores.unshift(store);
  persistSavedStores(nextStores);
  return store;
}

export function removeStoredSavedStore(storeId: number) {
  const currentStores = readStoredSavedStores();
  persistSavedStores(currentStores.filter((item) => item.store_id !== storeId));
}

export async function fetchSavedStores({
  token,
}: FetchSavedStoresOptions): Promise<SavedStoreRecord[]> {
  logDevStart("saved", "list", {
    requestUrl: `${getApiBase()}/saved-stores`,
  });
  const result = await apiRequest<{
    message?: string;
    savedStores?: unknown[];
  }>("/saved-stores", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    requestKind: "saved",
  });

  if (!result.success) {
    logDevFailure("saved", "list", result.error, {
      requestUrl: result.url,
      status: result.status,
    });
    throw new Error(result.error || "Could not load saved stores.");
  }

  const savedStores = Array.isArray(result.data?.savedStores)
    ? result.data.savedStores
        .map((item: unknown) => normalizeSavedStore(item))
        .filter((item: SavedStoreRecord | null): item is SavedStoreRecord => item !== null)
    : [];

  persistSavedStores(savedStores);
  logDevSuccess("saved", "list", {
    count: savedStores.length,
    requestUrl: result.url,
    status: result.status,
  });
  return savedStores;
}

export async function getSavedStores(options: FetchSavedStoresOptions) {
  return fetchSavedStores(options);
}

export async function saveStore({
  apiBase = getApiBase(),
  storeId,
  token,
}: FetchSavedStoresOptions & {
  storeId: number;
}) {
  logDevStart("saved", "save", {
    requestUrl: `${apiBase}/saved-stores`,
    storeId,
  });
  const result = await apiRequest<{
    message?: string;
  }>("/saved-stores", {
    body: JSON.stringify({ store_id: storeId }),
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    method: "POST",
    requestKind: "saved",
  });

  if (!result.success) {
    logDevFailure("saved", "save", result.error || "Could not save store.", {
      requestUrl: result.url,
      status: result.status,
      storeId,
    });
    throw new Error(result.error || "Could not save store.");
  }

  invalidateApiRequestCacheByPath("/saved-stores");
  logDevSuccess("saved", "save", {
    requestUrl: result.url,
    status: result.status,
    storeId,
  });
  return result.data;
}

export async function unsaveStore({
  apiBase = getApiBase(),
  storeId,
  token,
}: FetchSavedStoresOptions & {
  storeId: number;
}) {
  logDevStart("saved", "unsave", {
    requestUrl: `${apiBase}/saved-stores/${storeId}`,
    storeId,
  });
  const result = await apiRequest<{
    message?: string;
  }>(`/saved-stores/${storeId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    method: "DELETE",
    requestKind: "saved",
  });

  if (!result.success) {
    logDevFailure("saved", "unsave", result.error || "Could not remove this store.", {
      requestUrl: result.url,
      status: result.status,
      storeId,
    });
    throw new Error(result.error || "Could not remove this store.");
  }

  invalidateApiRequestCacheByPath("/saved-stores");
  logDevSuccess("saved", "unsave", {
    requestUrl: result.url,
    status: result.status,
    storeId,
  });
  return result.data;
}

export async function deleteSavedStore(options: FetchSavedStoresOptions & { storeId: number }) {
  return unsaveStore(options);
}
