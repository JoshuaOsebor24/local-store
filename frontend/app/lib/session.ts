"use client";

export const SESSION_CHANGED_EVENT = "neara:session-changed";

export type StoredUser = {
  id?: number;
  name?: string;
  email?: string;
  phone_number?: string | null;
  is_admin?: boolean;
  premium_status?: boolean;
  roles?: string[];
  is_store_owner?: boolean;
  primary_store_id?: number | string | null;
  created_at?: string;
  isAdmin?: boolean;
  isPro?: boolean;
  isStoreOwner?: boolean;
};

const ROLE_USER = "user";
const ROLE_PRO = "pro";
const ROLE_STORE_OWNER = "store_owner";
const ROLE_ORDER = [ROLE_USER, ROLE_PRO, ROLE_STORE_OWNER] as const;

function dedupeStoredRoles(roles: string[]) {
  const nextRoles = new Set<string>();

  for (const role of roles) {
    if (typeof role !== "string") {
      continue;
    }

    const normalizedRole = role.trim().toLowerCase();

    if (ROLE_ORDER.includes(normalizedRole as (typeof ROLE_ORDER)[number])) {
      nextRoles.add(normalizedRole);
    }
  }

  return ROLE_ORDER.filter((role) => nextRoles.has(role));
}

function normalizeStoredRoles(user: StoredUser) {
  const nextRoles = new Set<string>();

  for (const role of Array.isArray(user.roles) ? user.roles : []) {
    if (typeof role !== "string") {
      continue;
    }

    const normalizedRole = role.trim().toLowerCase();

    if (ROLE_ORDER.includes(normalizedRole as (typeof ROLE_ORDER)[number])) {
      nextRoles.add(normalizedRole);
    }
  }

  nextRoles.add(ROLE_USER);

  if (Boolean(user.isPro ?? user.premium_status)) {
    nextRoles.add(ROLE_PRO);
  }

  if (
    Boolean(user.isStoreOwner ?? user.is_store_owner) ||
    user.primary_store_id !== undefined && user.primary_store_id !== null
  ) {
    nextRoles.add(ROLE_STORE_OWNER);
  }

  return ROLE_ORDER.filter((role) => nextRoles.has(role));
}

function normalizeStoredUser(user: StoredUser | null): StoredUser | null {
  if (!user) {
    return null;
  }

  const roles = normalizeStoredRoles(user);
  const isPro = roles.includes(ROLE_PRO);
  const isStoreOwner = roles.includes(ROLE_STORE_OWNER);
  const isAdmin = Boolean(user.isAdmin ?? user.is_admin);

  return {
    ...user,
    is_admin: isAdmin,
    premium_status: isPro,
    roles,
    is_store_owner: isStoreOwner,
    isAdmin,
    isPro,
    isStoreOwner,
  };
}

function persistStoredUser(user: StoredUser) {
  const normalizedUser = normalizeStoredUser(user);

  if (!normalizedUser || typeof window === "undefined") {
    return null;
  }

  window.localStorage.setItem("user", JSON.stringify(normalizedUser));
  return normalizedUser;
}

export function readStoredUser(): StoredUser | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const rawUser = window.localStorage.getItem("user");

    if (!rawUser) {
      return null;
    }

    return normalizeStoredUser(JSON.parse(rawUser) as StoredUser);
  } catch (error) {
    console.error("Stored user parse failed", error);
    return null;
  }
}

export function readStoredToken() {
  if (typeof window === "undefined") {
    return null;
  }

  return window.localStorage.getItem("token");
}

export function storeStoredSession(token: string, user: StoredUser) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem("token", token);
  persistStoredUser(user);
  window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
}

export function updateStoredUser(patch: Partial<StoredUser>) {
  if (typeof window === "undefined") {
    return null;
  }

  const currentUser = readStoredUser();

  if (!currentUser) {
    return null;
  }

  const nextPatch: Partial<StoredUser> = { ...patch };

  if (!Array.isArray(nextPatch.roles)) {
    const nextRoles = [...normalizeStoredRoles(currentUser)];
    const shouldRemoveProRole =
      nextPatch.isPro === false || nextPatch.premium_status === false;
    const shouldAddProRole =
      nextPatch.isPro === true || nextPatch.premium_status === true;
    const shouldRemoveStoreOwnerRole =
      (nextPatch.isStoreOwner === false || nextPatch.is_store_owner === false) &&
      nextPatch.primary_store_id === null;
    const shouldAddStoreOwnerRole =
      nextPatch.isStoreOwner === true ||
      nextPatch.is_store_owner === true ||
      (nextPatch.primary_store_id !== undefined && nextPatch.primary_store_id !== null);

    const filteredRoles = nextRoles.filter((role) => {
      if (role === ROLE_PRO && shouldRemoveProRole) {
        return false;
      }

      if (role === ROLE_STORE_OWNER && shouldRemoveStoreOwnerRole) {
        return false;
      }

      return true;
    });

    if (shouldAddProRole) {
      filteredRoles.push(ROLE_PRO);
    }

    if (shouldAddStoreOwnerRole) {
      filteredRoles.push(ROLE_STORE_OWNER);
    }

    nextPatch.roles = dedupeStoredRoles(filteredRoles);
  }

  const nextUser = persistStoredUser({
    ...currentUser,
    ...nextPatch,
  });

  window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
  return nextUser;
}

export function readStoredRoles() {
  const user = readStoredUser();

  return {
    isAdmin: Boolean(user?.isAdmin),
    isPro: Boolean(user?.isPro),
    isStoreOwner: Boolean(user?.isStoreOwner),
  };
}

export function clearStoredSession() {
  if (typeof window === "undefined") {
    return;
  }

  [
    "token",
    "user",
    "recentStores",
    "neara:last-product-category",
    "neara:last-product-store-id",
  ].forEach((key) => {
    window.localStorage.removeItem(key);
  });

  window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
}
