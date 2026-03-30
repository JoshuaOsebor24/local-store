"use client";

import { useSyncExternalStore } from "react";
import type { ChatConversation, ChatConversationSummary } from "./chat";

type ChatUnreadSnapshot = {
  totalUnreadCount: number;
  unreadCountByConversation: Record<number, number>;
};

type Listener = () => void;

const listeners = new Set<Listener>();

let snapshot: ChatUnreadSnapshot = {
  totalUnreadCount: 0,
  unreadCountByConversation: {},
};

function emitChange() {
  listeners.forEach((listener) => listener());
}

function updateSnapshot(nextSnapshot: ChatUnreadSnapshot) {
  snapshot = nextSnapshot;
  emitChange();
}

function toUnreadCount(
  conversation: Pick<ChatConversationSummary, "has_unread"> & {
    unread_count?: number | null;
  },
) {
  if (typeof conversation.unread_count === "number" && conversation.unread_count > 0) {
    return conversation.unread_count;
  }

  return conversation.has_unread ? 1 : 0;
}

export function syncUnreadFromConversations(
  conversations: Array<
    Pick<ChatConversationSummary, "id" | "has_unread"> & {
      unread_count?: number | null;
    }
  >,
) {
  const unreadCountByConversation: Record<number, number> = {};

  for (const conversation of conversations) {
    const unreadCount = toUnreadCount(conversation);

    if (unreadCount > 0) {
      unreadCountByConversation[conversation.id] = unreadCount;
    }
  }

  updateSnapshot({
    totalUnreadCount: Object.values(unreadCountByConversation).reduce(
      (sum, unreadCount) => sum + unreadCount,
      0,
    ),
    unreadCountByConversation,
  });
}

export function upsertUnreadFromConversation(
  conversation:
    | (Pick<ChatConversationSummary, "id" | "has_unread"> & { unread_count?: number | null })
    | (Pick<ChatConversation, "id" | "has_unread"> & { unread_count?: number | null }),
) {
  const unreadCount = toUnreadCount(conversation);
  const nextUnreadCountByConversation = { ...snapshot.unreadCountByConversation };

  if (unreadCount > 0) {
    nextUnreadCountByConversation[conversation.id] = unreadCount;
  } else {
    delete nextUnreadCountByConversation[conversation.id];
  }

  updateSnapshot({
    totalUnreadCount: Object.values(nextUnreadCountByConversation).reduce(
      (sum, count) => sum + count,
      0,
    ),
    unreadCountByConversation: nextUnreadCountByConversation,
  });
}

export function markConversationUnreadAsRead(conversationId: number) {
  if (!snapshot.unreadCountByConversation[conversationId]) {
    return;
  }

  const nextUnreadCountByConversation = { ...snapshot.unreadCountByConversation };
  delete nextUnreadCountByConversation[conversationId];

  updateSnapshot({
    totalUnreadCount: Object.values(nextUnreadCountByConversation).reduce(
      (sum, count) => sum + count,
      0,
    ),
    unreadCountByConversation: nextUnreadCountByConversation,
  });
}

export function resetChatUnreadState() {
  updateSnapshot({
    totalUnreadCount: 0,
    unreadCountByConversation: {},
  });
}

function subscribe(listener: Listener) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return snapshot;
}

export function useChatUnreadState() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
