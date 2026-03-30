"use client";

import {
  apiRequest,
  buildJsonHeaders,
  getApiBase,
  invalidateApiRequestCacheByPath,
} from "./apiBase";
import { buildAuthHeaders, getAuthToken, getAuthUser } from "./auth";
import { logDevInfo } from "./devLogger";

export type ChatRole = "user" | "owner";

export type ChatMessage = {
  id: number;
  conversation_id: number;
  sender_id: number;
  receiver_id: number;
  text: string;
  created_at: string;
};

export type ChatConversationSummary = {
  id: number;
  user_id: number;
  user_name: string;
  store_id: number;
  store_name: string;
  owner_id: number;
  created_at: string;
  updated_at: string;
  last_message: string | null;
  last_message_at: string | null;
  last_message_sender_id: number | null;
  has_unread: boolean;
  unread_count?: number | null;
  viewer_role: ChatRole;
};

export type ChatConversation = ChatConversationSummary & {
  messages: ChatMessage[];
};

export type ChatStorePreview = {
  id: number;
  store_name: string;
};

type ChatRequestOptions = {
  apiBase?: string;
  signal?: AbortSignal;
  token?: string | null;
};

function unwrapChatPayload<T>(payload: T | { data?: T } | null | undefined) {
  if (
    payload &&
    typeof payload === "object" &&
    "data" in payload &&
    (payload as { data?: T }).data !== undefined
  ) {
    return (payload as { data: T }).data;
  }

  return payload as T;
}

function buildHeaders(token?: string | null, includeJson = false) {
  const authToken = token ?? getAuthToken();

  if (!authToken) {
    throw new Error("You need to log in first.");
  }

  const headers = buildAuthHeaders(authToken);
  return includeJson ? buildJsonHeaders(headers) : headers;
}

async function requestChatApi<T>(
  path: string,
  {
    apiBase = getApiBase(),
    signal,
    method,
    headers,
    body,
    fallbackMessage,
  }: {
    apiBase?: string;
    signal?: AbortSignal;
    method?: string;
    headers?: HeadersInit;
    body?: BodyInit;
    fallbackMessage: string;
  },
) {
  void apiBase;

  const result = await apiRequest<T>(path, {
    body,
    headers,
    method,
    requestKind: "chat",
    signal,
  });

  if (!result.success) {
    throw new Error(result.error || fallbackMessage);
  }

  return unwrapChatPayload(result.data);
}

async function fetchPublicStoreSummary(
  storeId: number,
  { apiBase = getApiBase(), signal }: Pick<ChatRequestOptions, "apiBase" | "signal"> = {},
) {
  const payload = await requestChatApi<{ store?: ChatStorePreview }>(`/stores/${storeId}`, {
    apiBase,
    signal,
    fallbackMessage: "Could not load this store.",
  });

  if (!payload.store) {
    throw new Error("Store not found.");
  }

  return payload.store;
}

export async function fetchChatConversations(
  role: ChatRole,
  { apiBase = getApiBase(), signal, token }: ChatRequestOptions = {},
) {
  const viewerId = getAuthUser()?.id ?? null;
  logDevInfo("chat", "fetch conversations", {
    apiBase,
    role,
    viewerId,
  });
  const payload = await requestChatApi<{ conversations?: ChatConversationSummary[] }>(
    `/chats?role=${role}`,
    {
      apiBase,
      signal,
      headers: buildHeaders(token),
      fallbackMessage: "Could not load chats.",
    },
  );

  return Array.isArray(payload.conversations) ? payload.conversations : [];
}

export async function fetchChatConversation(
  conversationId: number,
  { apiBase = getApiBase(), signal, token }: ChatRequestOptions = {},
) {
  const viewerId = getAuthUser()?.id ?? null;
  logDevInfo("chat", "fetch conversation", {
    apiBase,
    conversationId,
    viewerId,
  });
  const payload = await requestChatApi<{ conversation?: ChatConversation }>(
    `/chats/${conversationId}`,
    {
      apiBase,
      signal,
      headers: buildHeaders(token),
      fallbackMessage: "Could not load this conversation.",
    },
  );

  if (!payload.conversation) {
    throw new Error("Conversation not found.");
  }

  return payload.conversation;
}

export async function fetchStoreChatPreview(
  storeId: number,
  { apiBase = getApiBase(), signal, token }: ChatRequestOptions = {},
) {
  const viewerId = getAuthUser()?.id ?? null;
  logDevInfo("chat", "fetch store preview", {
    apiBase,
    storeId,
    viewerId,
  });
  try {
    const payload = await requestChatApi<{
      store?: ChatStorePreview;
      conversation?: ChatConversation | null;
    }>(`/chats/store/${storeId}`, {
      apiBase,
      signal,
      headers: buildHeaders(token),
      fallbackMessage: "Could not load this store chat.",
    });

    const store =
      payload.store ??
      (await fetchPublicStoreSummary(storeId, {
        apiBase,
        signal,
      }));

    return {
      store,
      conversation: payload.conversation ?? null,
    };
  } catch {
    const store = await fetchPublicStoreSummary(storeId, {
      apiBase,
      signal,
    });

    return {
      store,
      conversation: null,
    };
  }
}

export async function sendStoreChatMessage(
  storeId: number,
  text: string,
  { apiBase = getApiBase(), token }: ChatRequestOptions = {},
) {
  const viewerId = getAuthUser()?.id ?? null;
  logDevInfo("chat", "send store message payload", {
    apiBase,
    storeId,
    textLength: text.trim().length,
    viewerId,
  });
  const payload = await requestChatApi<{ conversation?: ChatConversation }>(
    `/chats/store/${storeId}/messages`,
    {
      apiBase,
      method: "POST",
      headers: buildHeaders(token, true),
      body: JSON.stringify({ text }),
      fallbackMessage: "Could not send this message.",
    },
  );

  if (!payload.conversation) {
    throw new Error("Message sent, but the conversation did not return.");
  }

  invalidateApiRequestCacheByPath("/chats");
  return payload.conversation;
}

export async function sendConversationChatMessage(
  conversationId: number,
  text: string,
  { apiBase = getApiBase(), token }: ChatRequestOptions = {},
) {
  const viewerId = getAuthUser()?.id ?? null;
  logDevInfo("chat", "send conversation message payload", {
    apiBase,
    conversationId,
    textLength: text.trim().length,
    viewerId,
  });
  const payload = await requestChatApi<{ conversation?: ChatConversation }>(
    `/chats/${conversationId}/messages`,
    {
      apiBase,
      method: "POST",
      headers: buildHeaders(token, true),
      body: JSON.stringify({ text }),
      fallbackMessage: "Could not send this reply.",
    },
  );

  if (!payload.conversation) {
    throw new Error("Reply sent, but the conversation did not return.");
  }

  invalidateApiRequestCacheByPath("/chats");
  return payload.conversation;
}

export async function markChatConversationRead(
  conversationId: number,
  { apiBase = getApiBase(), token }: ChatRequestOptions = {},
) {
  const payload = await requestChatApi<{ conversation?: ChatConversation }>(
    `/chats/${conversationId}/read`,
    {
      apiBase,
      method: "POST",
      headers: buildHeaders(token, true),
      body: JSON.stringify({}),
      fallbackMessage: "Could not update this conversation.",
    },
  );

  if (!payload.conversation) {
    throw new Error("Conversation updated, but no data returned.");
  }

  invalidateApiRequestCacheByPath("/chats");
  return payload.conversation;
}
