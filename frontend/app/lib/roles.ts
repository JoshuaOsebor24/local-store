"use client";

import type { AuthState } from "./auth";
import type { StoredUser } from "./session";

export type RoleCapabilities = {
  isAuthenticated: boolean;
  isAdmin: boolean;
  isPro: boolean;
  isStoreOwner: boolean;
  canAccessDashboard: boolean;
  canUseProFeatures: boolean;
  shouldShowStoreMode: boolean;
  shouldShowMyStore: boolean;
  primaryStoreId: number | string | null;
};

export type ChatNavigationItem = {
  href: "/chats" | "/store/chats" | "/chats/locked" | "/store/chats/locked";
  label: "Chats" | "Inbox";
};

export type MessagingMode = "user" | "owner";

export type MessagingPageAccess = {
  allowed: boolean;
  lockedHref: "/chats/locked" | "/store/chats/locked" | null;
};

export function getPrimaryStoreId(user: StoredUser | null | undefined) {
  return user?.primary_store_id ?? null;
}

export function getUserRoleCapabilities(user: StoredUser | null | undefined): Omit<
  RoleCapabilities,
  "canAccessDashboard"
> {
  const primaryStoreId = getPrimaryStoreId(user);
  const isAdmin = Boolean(user?.isAdmin ?? user?.is_admin);
  const isPro = Boolean(user?.isPro ?? user?.premium_status);
  const isStoreOwner = Boolean(
    user?.isStoreOwner ?? user?.is_store_owner ?? primaryStoreId,
  );

  return {
    isAuthenticated: false,
    isAdmin,
    isPro,
    isStoreOwner,
    canUseProFeatures: isPro,
    shouldShowStoreMode: !isStoreOwner,
    shouldShowMyStore: isStoreOwner,
    primaryStoreId,
  };
}

export function getAuthRoleCapabilities(
  authState: Pick<AuthState, "isAuthenticated" | "isAdmin" | "isPro" | "isStoreOwner" | "user">,
): RoleCapabilities {
  const userCapabilities = getUserRoleCapabilities(authState.user);
  const isAuthenticated = Boolean(authState.isAuthenticated);
  const isAdmin = Boolean(authState.isAdmin || userCapabilities.isAdmin);
  const isPro = Boolean(authState.isPro || userCapabilities.isPro);
  const isStoreOwner = Boolean(authState.isStoreOwner || userCapabilities.isStoreOwner);

  return {
    isAuthenticated,
    isAdmin,
    isPro,
    isStoreOwner,
    canAccessDashboard: isAuthenticated,
    canUseProFeatures: isAuthenticated && isPro,
    shouldShowStoreMode: isAuthenticated && !isStoreOwner,
    shouldShowMyStore: isAuthenticated && isStoreOwner,
    primaryStoreId: userCapabilities.primaryStoreId,
  };
}

export function getChatNavigationItem(
  roleCapabilities: Pick<RoleCapabilities, "isAuthenticated" | "isStoreOwner" | "isPro">,
): ChatNavigationItem | null {
  if (!roleCapabilities.isAuthenticated) {
    return null;
  }

  return roleCapabilities.isStoreOwner
    ? {
        href: roleCapabilities.isPro ? "/store/chats" : "/store/chats/locked",
        label: "Inbox",
      }
    : {
        href: roleCapabilities.isPro ? "/chats" : "/chats/locked",
        label: "Chats",
      };
}

export function getMessagingPageAccess(
  roleCapabilities: Pick<RoleCapabilities, "isAuthenticated" | "isStoreOwner" | "isPro">,
  mode: MessagingMode,
): MessagingPageAccess {
  if (!roleCapabilities.isAuthenticated) {
    return {
      allowed: true,
      lockedHref: null,
    };
  }

  if (mode === "owner") {
    if (roleCapabilities.isStoreOwner && !roleCapabilities.isPro) {
      return {
        allowed: false,
        lockedHref: "/store/chats/locked",
      };
    }

    return {
      allowed: true,
      lockedHref: null,
    };
  }

  if (!roleCapabilities.isPro) {
    return {
      allowed: false,
      lockedHref: "/chats/locked",
    };
  }

  return {
    allowed: true,
    lockedHref: null,
  };
}
