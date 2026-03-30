"use client";

import { useSyncExternalStore } from "react";
import { clearApiRequestCache } from "./apiBase";
import { getUserRoleCapabilities } from "./roles";
import {
  clearStoredSession,
  readStoredToken,
  readStoredUser,
  SESSION_CHANGED_EVENT,
  type StoredUser,
} from "./session";

export type AuthState = {
  hydrated: boolean;
  token: string | null;
  user: StoredUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isPro: boolean;
  isStoreOwner: boolean;
};

const DEFAULT_AUTH_STATE: AuthState = {
  hydrated: false,
  token: null,
  user: null,
  isAuthenticated: false,
  isAdmin: false,
  isPro: false,
  isStoreOwner: false,
};

let cachedTokenValue: string | null = null;
let cachedUserValue: string | null = null;
let cachedAuthState: AuthState = DEFAULT_AUTH_STATE;
const authListeners = new Set<() => void>();
let hasBoundAuthEvents = false;

function buildAuthStateFromValues(
  token: string | null,
  user: StoredUser | null,
): AuthState {
  const roleCapabilities = getUserRoleCapabilities(user);

  if (!token && !user) {
    return {
      ...DEFAULT_AUTH_STATE,
      hydrated: true,
    };
  }

  return {
    hydrated: true,
    token,
    user,
    isAuthenticated: Boolean(token),
    isAdmin: roleCapabilities.isAdmin,
    isPro: roleCapabilities.isPro,
    isStoreOwner: roleCapabilities.isStoreOwner,
  };
}

function readAuthSnapshot(): AuthState {
  if (typeof window === "undefined") {
    return DEFAULT_AUTH_STATE;
  }

  const token = readStoredToken();
  const userRaw = window.localStorage.getItem("user");

  if (
    cachedAuthState.hydrated &&
    token === cachedTokenValue &&
    userRaw === cachedUserValue
  ) {
    return cachedAuthState;
  }

  cachedTokenValue = token;
  cachedUserValue = userRaw;
  cachedAuthState = buildAuthStateFromValues(token, readStoredUser());
  return cachedAuthState;
}

function emitAuthStateIfChanged() {
  const previousSnapshot = cachedAuthState;
  const nextSnapshot = readAuthSnapshot();

  if (nextSnapshot === previousSnapshot) {
    return;
  }

  authListeners.forEach((listener) => {
    listener();
  });
}

function ensureAuthEventBindings() {
  if (typeof window === "undefined" || hasBoundAuthEvents) {
    return;
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key && event.key !== "token" && event.key !== "user") {
      return;
    }

    emitAuthStateIfChanged();
  };

  const handleSessionChanged = () => {
    emitAuthStateIfChanged();
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(SESSION_CHANGED_EVENT, handleSessionChanged);
  hasBoundAuthEvents = true;
}

function getServerSnapshot(): AuthState {
  return DEFAULT_AUTH_STATE;
}

function subscribeAuthState(onStoreChange: () => void) {
  ensureAuthEventBindings();
  authListeners.add(onStoreChange);

  return () => {
    authListeners.delete(onStoreChange);
  };
}

export function getAuthState() {
  return readAuthSnapshot();
}

export function getAuthToken() {
  return getAuthState().token;
}

export function getAuthUser() {
  return getAuthState().user;
}

export function useAuthState() {
  return useSyncExternalStore(subscribeAuthState, readAuthSnapshot, getServerSnapshot);
}

export function buildAuthHeaders(token?: string | null, headers?: HeadersInit) {
  const authToken = token ?? getAuthToken();
  const nextHeaders = new Headers(headers);

  if (authToken) {
    nextHeaders.set("Authorization", `Bearer ${authToken}`);
  }

  return nextHeaders;
}

export function logout() {
  clearApiRequestCache();
  clearStoredSession();
}
