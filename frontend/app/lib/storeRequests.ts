"use client";

import { readStoredUser } from "./session";

export const REQUESTS_CHANGED_EVENT = "neara:requests-changed";

const STORAGE_PREFIX = "neara:store-requests:v1";

export type RequestType = "availability" | "reserve" | "question";
export type RequestStatus = "pending" | "confirmed";

export type RequestMessage = {
  id: string;
  sender: "user" | "store";
  text: string;
  createdAt: string;
};

export type StoredRequestThread = {
  id: string;
  storeId: string;
  storeName: string;
  productId: string | null;
  productName: string;
  productPrice: number | null;
  variantId: string | null;
  variantName: string | null;
  requestType: RequestType | null;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
  messages: RequestMessage[];
};

type ThreadIdentity = {
  storeId: string | number;
  productId?: string | number | null;
  variantId?: string | number | null;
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

function normalizeNumericValue(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function normalizeMessage(value: unknown): RequestMessage | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const raw = value as Partial<RequestMessage>;

  if (
    typeof raw.id !== "string" ||
    (raw.sender !== "user" && raw.sender !== "store") ||
    typeof raw.text !== "string" ||
    typeof raw.createdAt !== "string"
  ) {
    return null;
  }

  return {
    id: raw.id,
    sender: raw.sender,
    text: raw.text,
    createdAt: raw.createdAt,
  };
}

function normalizeThread(value: unknown): StoredRequestThread | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const raw = value as Partial<StoredRequestThread>;

  if (
    typeof raw.id !== "string" ||
    typeof raw.storeId !== "string" ||
    typeof raw.storeName !== "string" ||
    typeof raw.productName !== "string" ||
    typeof raw.createdAt !== "string" ||
    typeof raw.updatedAt !== "string" ||
    (raw.requestType !== null &&
      raw.requestType !== undefined &&
      raw.requestType !== "availability" &&
      raw.requestType !== "reserve" &&
      raw.requestType !== "question") ||
    (raw.status !== "pending" && raw.status !== "confirmed")
  ) {
    return null;
  }

  const messages = Array.isArray(raw.messages)
    ? raw.messages
        .map((message) => normalizeMessage(message))
        .filter((message): message is RequestMessage => message !== null)
    : [];

  return {
    id: raw.id,
    storeId: raw.storeId,
    storeName: raw.storeName,
    productId:
      raw.productId === null || raw.productId === undefined
        ? null
        : String(raw.productId),
    productName: raw.productName,
    productPrice: normalizeNumericValue(raw.productPrice),
    variantId:
      raw.variantId === null || raw.variantId === undefined
        ? null
        : String(raw.variantId),
    variantName:
      typeof raw.variantName === "string" && raw.variantName.trim()
        ? raw.variantName
        : null,
    requestType: raw.requestType ?? null,
    status: raw.status,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    messages,
  };
}

function sortThreads(threads: StoredRequestThread[]) {
  return [...threads].sort(
    (left, right) =>
      new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
  );
}

function persistThreads(threads: StoredRequestThread[]) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(buildStorageKey(), JSON.stringify(sortThreads(threads)));
  window.dispatchEvent(new Event(REQUESTS_CHANGED_EVENT));
}

export function buildRequestThreadId({
  storeId,
  productId,
  variantId,
}: ThreadIdentity) {
  return [
    `store-${String(storeId)}`,
    `product-${productId === null || productId === undefined ? "general" : String(productId)}`,
    `variant-${variantId === null || variantId === undefined ? "base" : String(variantId)}`,
  ].join(":");
}

export function createRequestMessage(
  sender: RequestMessage["sender"],
  text: string,
  createdAt = new Date().toISOString(),
): RequestMessage {
  const messageId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  return {
    id: messageId,
    sender,
    text,
    createdAt,
  };
}

export function readStoredRequestThreads() {
  if (typeof window === "undefined") {
    return [] as StoredRequestThread[];
  }

  try {
    const rawValue = window.localStorage.getItem(buildStorageKey());

    if (!rawValue) {
      return [];
    }

    const parsed = JSON.parse(rawValue) as unknown;

    if (!Array.isArray(parsed)) {
      return [];
    }

    return sortThreads(
      parsed
        .map((item) => normalizeThread(item))
        .filter((item): item is StoredRequestThread => item !== null),
    );
  } catch (error) {
    console.error("Request threads parse failed", error);
    return [];
  }
}

export function readStoredRequestThread(threadId: string) {
  return readStoredRequestThreads().find((thread) => thread.id === threadId) ?? null;
}

export function upsertStoredRequestThread(thread: StoredRequestThread) {
  const currentThreads = readStoredRequestThreads();
  const nextThreads = currentThreads.filter((item) => item.id !== thread.id);
  nextThreads.unshift(thread);
  persistThreads(nextThreads);
  return thread;
}

export function formatRequestTypeLabel(requestType: RequestType | null) {
  if (requestType === "availability") {
    return "Availability";
  }

  if (requestType === "reserve") {
    return "Reservation";
  }

  if (requestType === "question") {
    return "Question";
  }

  return "Request";
}

export function hasStartedRequest(thread: StoredRequestThread) {
  return thread.messages.some((message) => message.sender === "user");
}
