"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import BackButton from "./BackButton";
import Button from "./Button";
import EmptyState from "./EmptyState";
import InlineNotice from "./InlineNotice";
import SectionHeader from "./SectionHeader";
import TextField from "./TextField";
import {
  fetchChatConversation,
  fetchChatConversations,
  fetchStoreChatPreview,
  markChatConversationRead,
  sendConversationChatMessage,
  sendStoreChatMessage,
  type ChatConversation,
  type ChatConversationSummary,
  type ChatRole,
  type ChatStorePreview,
} from "../lib/chat";
import { getApiBase } from "../lib/apiBase";
import { useAuthState } from "../lib/auth";
import {
  logDevFailure,
  logDevInfo,
  logDevStart,
  logDevSuccess,
  logDevWarn,
} from "../lib/devLogger";
import {
  markConversationUnreadAsRead,
  syncUnreadFromConversations,
  upsertUnreadFromConversation,
  useChatUnreadState,
} from "../lib/chatUnread";
import { APP_MESSAGES } from "../lib/messages";
import { getAuthRoleCapabilities } from "../lib/roles";

type ChatWorkspaceProps = {
  mode: ChatRole;
};

type RequestChoice = "availability" | "reserve" | "question";
type ChatMessageStatus = "sending" | "sent" | "failed";
type ChatUiMessage = {
  id: number;
  conversation_id: number;
  sender_id: number;
  receiver_id: number;
  text: string;
  created_at: string;
  clientId?: string;
  status: ChatMessageStatus;
};

type ChatUiConversation = Omit<ChatConversation, "messages"> & {
  messages: ChatUiMessage[];
};

function parsePositiveInteger(value: string | null) {
  if (!value) {
    return null;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

function formatBubbleTime(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Now";
  }

  return date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatListTime(value: string | null) {
  if (!value) {
    return "";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const now = new Date();
  const isSameDay = date.toDateString() === now.toDateString();

  if (isSameDay) {
    return date.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

function sortConversations(items: ChatConversationSummary[]) {
  return [...items].sort((left, right) => {
    const leftTime = Date.parse(left.last_message_at || left.updated_at || left.created_at);
    const rightTime = Date.parse(right.last_message_at || right.updated_at || right.created_at);

    return rightTime - leftTime;
  });
}

function toConversationSummary(conversation: ChatConversation): ChatConversationSummary {
  return {
    id: conversation.id,
    user_id: conversation.user_id,
    user_name: conversation.user_name,
    store_id: conversation.store_id,
    store_name: conversation.store_name,
    owner_id: conversation.owner_id,
    created_at: conversation.created_at,
    updated_at: conversation.updated_at,
    last_message: conversation.last_message,
    last_message_at: conversation.last_message_at,
    last_message_sender_id: conversation.last_message_sender_id,
    has_unread: conversation.has_unread,
    unread_count: conversation.unread_count,
    viewer_role: conversation.viewer_role,
  };
}

function upsertConversationSummary(
  current: ChatConversationSummary[],
  incoming: ChatConversationSummary,
) {
  const next = current.filter((item) => item.id !== incoming.id);
  next.unshift(incoming);
  return sortConversations(next);
}

function parseRequestChoice(value: string | null): RequestChoice | null {
  if (
    value === "availability" ||
    value === "reserve" ||
    value === "question"
  ) {
    return value;
  }

  return null;
}

function buildRequestMessage(choice: RequestChoice | null) {
  if (choice === "availability") {
    return "Hi, is this product still available?";
  }

  if (choice === "reserve") {
    return "Hi, can you reserve this product for me? I'll be there soon.";
  }

  if (choice === "question") {
    return "Hi, I have a question about this product.";
  }

  return "";
}

function formatProductPrice(value: string | null) {
  if (!value) {
    return "";
  }

  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? `₦${parsed.toLocaleString()}` : "";
}

function buildContextLabel(productName: string, variantName: string | null) {
  if (!productName) {
    return "";
  }

  return variantName ? `${productName} · ${variantName}` : productName;
}

function getChatListErrorMessage() {
  return "Couldn't load chats";
}

function getChatThreadErrorMessage() {
  return "Couldn't load chats";
}

function getChatComposeErrorMessage() {
  return "Couldn't send this message";
}

function toUiMessage(message: ChatConversation["messages"][number]): ChatUiMessage {
  return {
    ...message,
    status: "sent",
  };
}

function toUiConversation(conversation: ChatConversation): ChatUiConversation {
  return {
    ...conversation,
    messages: conversation.messages.map(toUiMessage),
  };
}

function mergeConversationMessages(
  currentMessages: ChatUiMessage[],
  incomingMessages: ChatConversation["messages"],
) {
  const nextMessages = [...currentMessages];
  const messageIndexById = new Map<number, number>();

  for (let index = 0; index < nextMessages.length; index += 1) {
    const message = nextMessages[index];

    if (!message.clientId) {
      messageIndexById.set(message.id, index);
    }
  }

  for (const incomingMessage of incomingMessages) {
    const nextIncomingMessage = toUiMessage(incomingMessage);
    const existingIndex = messageIndexById.get(incomingMessage.id);

    if (existingIndex !== undefined) {
      nextMessages[existingIndex] = {
        ...nextMessages[existingIndex],
        ...nextIncomingMessage,
      };
      continue;
    }

    const optimisticIndex = nextMessages.findIndex(
      (message) =>
        Boolean(message.clientId) &&
        message.status !== "failed" &&
        message.sender_id === incomingMessage.sender_id &&
        message.text === incomingMessage.text,
    );

    if (optimisticIndex >= 0) {
      nextMessages[optimisticIndex] = {
        ...nextIncomingMessage,
      };
      messageIndexById.set(incomingMessage.id, optimisticIndex);
      continue;
    }

    nextMessages.push(nextIncomingMessage);
    messageIndexById.set(incomingMessage.id, nextMessages.length - 1);
  }

  return [...nextMessages].sort(
    (left, right) => Date.parse(left.created_at) - Date.parse(right.created_at),
  );
}

function mergeConversationState(
  currentConversation: ChatUiConversation | null,
  incomingConversation: ChatConversation,
): ChatUiConversation {
  const nextConversation = toUiConversation(incomingConversation);

  if (!currentConversation || currentConversation.id !== incomingConversation.id) {
    return nextConversation;
  }

  return {
    ...nextConversation,
    messages: mergeConversationMessages(
      currentConversation.messages,
      incomingConversation.messages,
    ),
  };
}

function buildOptimisticMessage({
  clientId,
  conversationId,
  createdAt,
  currentUserId,
  text,
}: {
  clientId: string;
  conversationId: number;
  createdAt: string;
  currentUserId: number;
  text: string;
}): ChatUiMessage {
  return {
    id: -Date.now(),
    clientId,
    conversation_id: conversationId,
    sender_id: currentUserId,
    receiver_id: 0,
    text,
    created_at: createdAt,
    status: "sending",
  };
}

function validateChatDraft(value: string) {
  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return "Enter a message before sending.";
  }

  if (trimmedValue.length > 4000) {
    return "Message is too long. Keep it under 4000 characters.";
  }

  return "";
}

function GateCard({
  title,
  description,
  actionHref,
  actionLabel,
  secondaryHref,
  secondaryLabel,
}: {
  title: string;
  description: string;
  actionHref: string;
  actionLabel: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}) {
  return (
    <main className="min-h-[100svh] bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.16),_transparent_28%),linear-gradient(180deg,_#020617_0%,_#0f172a_45%,_#020617_100%)] px-4 py-8 text-white">
      <div className="mx-auto flex min-h-[calc(100svh-4rem)] w-full max-w-lg items-center">
        <section className="w-full rounded-[32px] border border-white/10 bg-white/[0.06] p-6 shadow-[0_30px_80px_rgba(2,6,23,0.52)] backdrop-blur-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-200">
            Neara Chat
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white">{title}</h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">{description}</p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={actionHref}
              className="rounded-full bg-white px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-slate-200 active:scale-[0.98]"
            >
              {actionLabel}
            </Link>
            {secondaryHref && secondaryLabel ? (
              <Link
                href={secondaryHref}
                className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98]"
              >
                {secondaryLabel}
              </Link>
            ) : null}
          </div>
        </section>
      </div>
    </main>
  );
}

function RequestChoiceIcon({ choice }: { choice: RequestChoice }) {
  if (choice === "availability") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path strokeLinecap="round" strokeLinejoin="round" d="M7 12.5 10.5 16 17 8.5" />
        <circle cx="12" cy="12" r="8.25" />
      </svg>
    );
  }

  if (choice === "reserve") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.5h9m-9 4h6m-7 7h10.5a1.5 1.5 0 0 0 1.5-1.5V6A1.5 1.5 0 0 0 16.5 4.5h-9A1.5 1.5 0 0 0 6 6v12a1.5 1.5 0 0 0 1.5 1.5Z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 9.75h7.5M8.25 13.25H13.5M7.5 19.5l1.9-2.3a1 1 0 0 1 .78-.36h6.32A2.5 2.5 0 0 0 19 14.34V7.5A2.5 2.5 0 0 0 16.5 5h-9A2.5 2.5 0 0 0 5 7.5v6.84a2.5 2.5 0 0 0 2.5 2.5Z" />
    </svg>
  );
}

function RequestChoiceButton({
  choice,
  eyebrow,
  description,
  title,
  message,
  onClick,
}: {
  choice: RequestChoice;
  eyebrow: string;
  description: string;
  title: string;
  message: string;
  onClick: () => void;
}) {
  const tone =
    choice === "availability"
      ? {
          border: "border-emerald-300/14",
          glow: "shadow-[0_24px_60px_rgba(16,185,129,0.12)]",
          chip: "text-emerald-200",
          icon: "border-emerald-300/16 bg-emerald-400/12 text-emerald-100",
          quote: "border-emerald-300/14 bg-emerald-400/10 text-emerald-50/95",
          wash: "radial-gradient(circle_at_top_right, rgba(16,185,129,0.20), transparent 42%)",
        }
      : choice === "reserve"
        ? {
            border: "border-amber-300/14",
            glow: "shadow-[0_24px_60px_rgba(245,158,11,0.12)]",
            chip: "text-amber-200",
            icon: "border-amber-300/16 bg-amber-400/12 text-amber-100",
            quote: "border-amber-300/14 bg-amber-400/10 text-amber-50/95",
            wash: "radial-gradient(circle_at_top_right, rgba(245,158,11,0.18), transparent 42%)",
          }
        : {
            border: "border-sky-300/14",
            glow: "shadow-[0_24px_60px_rgba(56,189,248,0.12)]",
            chip: "text-sky-200",
            icon: "border-sky-300/16 bg-sky-400/12 text-sky-100",
            quote: "border-sky-300/14 bg-sky-400/10 text-sky-50/95",
            wash: "radial-gradient(circle_at_top_right, rgba(56,189,248,0.18), transparent 42%)",
          };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative w-full overflow-hidden rounded-[30px] border bg-[#0f172a]/88 px-5 py-5 text-left ${tone.border} ${tone.glow} transition hover:bg-[#111c31] active:scale-[0.99]`}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-90"
        style={{ backgroundImage: tone.wash }}
      />
      <div className="relative flex items-start justify-between gap-4">
        <div className="flex min-w-0 gap-4">
          <div className={`flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl border ${tone.icon}`}>
            <RequestChoiceIcon choice={choice} />
          </div>
          <div className="min-w-0">
            <p className={`text-[11px] font-semibold uppercase tracking-[0.18em] ${tone.chip}`}>
              {eyebrow}
            </p>
            <p className="mt-2 text-xl font-semibold text-white">{title}</p>
            <p className="mt-2 text-sm text-slate-300">{description}</p>
            <div className={`mt-3 rounded-2xl border px-3 py-2 text-xs leading-5 ${tone.quote}`}>
              {message}
            </div>
          </div>
        </div>
        <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-lg text-white/90">
          →
        </span>
      </div>
    </button>
  );
}

export default function ChatWorkspace({ mode }: ChatWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const apiBase = useMemo(() => getApiBase(), []);
  const authState = useAuthState();
  const roleCapabilities = getAuthRoleCapabilities(authState);

  const initialConversationId = parsePositiveInteger(searchParams.get("conversation"));
  const initialStoreId =
    mode === "user" ? parsePositiveInteger(searchParams.get("store")) : null;
  const requestChoice = parseRequestChoice(searchParams.get("request"));
  const productName = searchParams.get("product")?.trim() || "";
  const variantName = searchParams.get("variant")?.trim() || null;
  const productPriceLabel = formatProductPrice(searchParams.get("price"));
  const initialDraft = buildRequestMessage(requestChoice);
  const contextLabel = buildContextLabel(productName, variantName);
  const returnQuery = searchParams.toString();
  const returnPath =
    mode === "owner"
      ? `/store/chats${returnQuery ? `?${returnQuery}` : ""}`
      : `/chats${returnQuery ? `?${returnQuery}` : ""}`;

  const [conversations, setConversations] = useState<ChatConversationSummary[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<ChatUiConversation | null>(
    null,
  );
  const [storePreview, setStorePreview] = useState<ChatStorePreview | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(
    initialConversationId,
  );
  const [activeStoreId, setActiveStoreId] = useState<number | null>(initialStoreId);
  const [draft, setDraft] = useState(initialDraft);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoadingThread, setIsLoadingThread] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [listError, setListError] = useState("");
  const [threadError, setThreadError] = useState("");
  const [composeError, setComposeError] = useState("");
  const [hasLoadedList, setHasLoadedList] = useState(false);
  const [hasLoadedThread, setHasLoadedThread] = useState(false);
  const threadViewportRef = useRef<HTMLDivElement | null>(null);
  const shouldStickToBottomRef = useRef(true);
  const previousMessageCountRef = useRef(0);
  const previousActiveConversationIdRef = useRef<number | null>(null);
  const latestActiveConversationIdRef = useRef<number | null>(initialConversationId);
  const latestActiveStoreIdRef = useRef<number | null>(initialStoreId);
  const { totalUnreadCount, unreadCountByConversation } = useChatUnreadState();

  const sessionReady = authState.hydrated;
  const user = authState.user;
  const token = authState.token;
  const isLoggedIn = roleCapabilities.isAuthenticated;
  const isPro = roleCapabilities.isPro;
  const isStoreOwner = roleCapabilities.isStoreOwner;
  const canLoadChats =
    sessionReady &&
    isLoggedIn &&
    ((mode === "user" && roleCapabilities.canUseProFeatures) ||
      (mode === "owner" && isStoreOwner && roleCapabilities.canUseProFeatures));
  const shouldShowRequestChoices =
    mode === "user" &&
    initialStoreId !== null &&
    initialConversationId === null &&
    requestChoice === null;
  const hasThreadTarget = Boolean(activeConversationId || (mode === "user" && activeStoreId));
  const showListOnMobile = !hasThreadTarget;
  const currentUserId = typeof user?.id === "number" ? user.id : null;

  const activeTitle = selectedConversation
    ? mode === "owner"
      ? selectedConversation.user_name
      : selectedConversation.store_name
    : storePreview?.store_name || (mode === "owner" ? "Select a chat" : "Start a conversation");

  const activeMeta = selectedConversation
    ? mode === "owner"
      ? selectedConversation.store_name
      : "Only real store replies appear here."
    : mode === "owner"
      ? "Choose a conversation to reply."
      : "Send a real message to this store.";

  const showPendingReplyNote =
    mode === "user" &&
    Boolean(
      currentUserId &&
        selectedConversation?.messages.length &&
        selectedConversation.messages[selectedConversation.messages.length - 1]?.sender_id ===
          currentUserId,
    );
  const activeUnreadCount = activeConversationId
    ? unreadCountByConversation[activeConversationId] ?? 0
    : 0;
  const shouldShowListError = Boolean(listError) && !isLoadingList && conversations.length === 0;
  const shouldShowThreadError =
    Boolean(threadError) &&
    !isLoadingThread &&
    !(selectedConversation?.messages.length || storePreview);

  useEffect(() => {
    if (!sessionReady) {
      return;
    }

    const detectedRole =
      mode === "owner"
        ? isStoreOwner
          ? isPro
            ? "owner-pro"
            : "owner-not-pro"
          : "not-store-owner"
        : isPro
          ? "pro"
          : "not-pro";

    logDevInfo("chat", "page opened", {
      mode,
      isAuthenticated: roleCapabilities.isAuthenticated,
      isPro: roleCapabilities.isPro,
      isStoreOwner: roleCapabilities.isStoreOwner,
      canLoadChats,
    });
    logDevInfo("chat", "role detected", {
      mode,
      detectedRole,
      isPro,
      isStoreOwner,
    });
  }, [
    canLoadChats,
    isPro,
    isStoreOwner,
    mode,
    roleCapabilities.isAuthenticated,
    roleCapabilities.isPro,
    roleCapabilities.isStoreOwner,
    sessionReady,
  ]);

  useEffect(() => {
    latestActiveConversationIdRef.current = activeConversationId;
    latestActiveStoreIdRef.current = activeStoreId;
  }, [activeConversationId, activeStoreId]);

  useEffect(() => {
    if (mode !== "user") {
      return;
    }

    setDraft(buildRequestMessage(requestChoice));
    setComposeError("");
  }, [mode, requestChoice]);

  useEffect(() => {
    syncUnreadFromConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    if (!selectedConversation?.id || !selectedConversation.has_unread) {
      return;
    }

    markConversationUnreadAsRead(selectedConversation.id);
  }, [selectedConversation?.has_unread, selectedConversation?.id]);

  useEffect(() => {
    const viewport = threadViewportRef.current;

    if (!viewport) {
      return;
    }

    const handleScroll = () => {
      const distanceFromBottom =
        viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;

      shouldStickToBottomRef.current = distanceFromBottom < 48;
    };

    handleScroll();
    viewport.addEventListener("scroll", handleScroll, {
      passive: true,
    });

    return () => {
      viewport.removeEventListener("scroll", handleScroll);
    };
  }, [selectedConversation?.id]);

  useEffect(() => {
    const viewport = threadViewportRef.current;

    if (!viewport || !selectedConversation) {
      previousMessageCountRef.current = 0;
      previousActiveConversationIdRef.current = selectedConversation?.id ?? null;
      return;
    }

    const hasConversationChanged =
      previousActiveConversationIdRef.current !== selectedConversation.id;
    const hasNewMessages =
      selectedConversation.messages.length > previousMessageCountRef.current;

    if (hasConversationChanged || (hasNewMessages && shouldStickToBottomRef.current)) {
      viewport.scrollTop = viewport.scrollHeight;
    }

    previousActiveConversationIdRef.current = selectedConversation.id;
    previousMessageCountRef.current = selectedConversation.messages.length;
  }, [selectedConversation]);

  const loadConversationList = useEffectEvent(async (signal?: AbortSignal) => {
    if (!token) {
      return;
    }

    try {
      logDevStart("chat", "list request", {
        mode,
      });
      const items = await fetchChatConversations(mode, {
        apiBase,
        signal,
        token,
      });

      setConversations(items);
      setListError("");
      setHasLoadedList(true);
      logDevSuccess("chat", "list request", {
        mode,
        count: items.length,
      });

      if (activeConversationId && !items.some((item) => item.id === activeConversationId)) {
        setActiveConversationId(null);
        setSelectedConversation(null);
      }

      if (mode === "user" && activeStoreId) {
        const matchingConversation = items.find((item) => item.store_id === activeStoreId);

        if (matchingConversation) {
          setActiveConversationId(matchingConversation.id);
          setStorePreview({
            id: matchingConversation.store_id,
            store_name: matchingConversation.store_name,
          });
        }
      }
    } catch (error) {
      if (isAbortError(error)) {
        return;
      }

      logDevFailure("chat", "list request", error, {
        mode,
      });
      if (!hasLoadedList) {
        setListError(getChatListErrorMessage());
      }
    } finally {
      setIsLoadingList(false);
    }
  });

  useEffect(() => {
    if (!canLoadChats) {
      setIsLoadingList(false);
      setHasLoadedList(false);
      setConversations([]);
      return;
    }

    if (!hasLoadedList) {
      setIsLoadingList(true);
    }

    const controller = new AbortController();
    void loadConversationList(controller.signal);

    const intervalId = window.setInterval(() => {
      void loadConversationList();
    }, mode === "owner" ? 5000 : 6000);

    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [canLoadChats, hasLoadedList, mode]);

  useEffect(() => {
    if (!canLoadChats || mode !== "user" || !activeStoreId || activeConversationId) {
      return;
    }

    const requestedStoreId = activeStoreId;
    const controller = new AbortController();
    setIsLoadingThread(true);
    setThreadError("");

    logDevStart("chat", "store preview request", {
      mode,
      storeId: activeStoreId,
    });
    void fetchStoreChatPreview(requestedStoreId, {
      apiBase,
      signal: controller.signal,
      token,
    })
      .then(({ store, conversation }) => {
        if (
          controller.signal.aborted ||
          latestActiveStoreIdRef.current !== requestedStoreId ||
          latestActiveConversationIdRef.current !== null
        ) {
          return;
        }

        setStorePreview(store);
        logDevSuccess("chat", "store preview request", {
          mode,
          storeId: requestedStoreId,
          hasConversation: Boolean(conversation),
        });

        if (conversation) {
          setSelectedConversation((current) =>
            mergeConversationState(current, conversation),
          );
          setActiveConversationId(conversation.id);
          setConversations((current) =>
            upsertConversationSummary(current, toConversationSummary(conversation)),
          );
          upsertUnreadFromConversation(conversation);
        } else {
          setSelectedConversation(null);
        }
        setHasLoadedThread(true);
      })
      .catch((error) => {
        if (isAbortError(error)) {
          return;
        }

        logDevFailure("chat", "store preview request", error, {
          mode,
          storeId: requestedStoreId,
        });
        if (!hasLoadedThread) {
          setThreadError(getChatThreadErrorMessage());
        }
      })
      .finally(() => {
        setIsLoadingThread(false);
      });

    return () => {
      controller.abort();
    };
  }, [activeConversationId, activeStoreId, apiBase, canLoadChats, hasLoadedThread, mode, token]);

  const loadConversationDetail = useEffectEvent(async (signal?: AbortSignal) => {
    if (!activeConversationId || !token) {
      return;
    }

    try {
      logDevStart("chat", "thread request", {
        mode,
        conversationId: activeConversationId,
      });
      const conversation = await fetchChatConversation(activeConversationId, {
        apiBase,
        signal,
        token,
      });

      setSelectedConversation((current) =>
        mergeConversationState(current, conversation),
      );
      setStorePreview({
        id: conversation.store_id,
        store_name: conversation.store_name,
      });
      setThreadError("");
      setHasLoadedThread(true);
      logDevSuccess("chat", "thread request", {
        mode,
        conversationId: activeConversationId,
        messageCount: conversation.messages.length,
      });
      setConversations((current) =>
        upsertConversationSummary(current, toConversationSummary(conversation)),
      );
      upsertUnreadFromConversation(conversation);
    } catch (error) {
      if (isAbortError(error)) {
        return;
      }

      logDevFailure("chat", "thread request", error, {
        mode,
        conversationId: activeConversationId,
      });
      if (!hasLoadedThread) {
        setThreadError(getChatThreadErrorMessage());
      }
    } finally {
      setIsLoadingThread(false);
    }
  });

  useEffect(() => {
    if (!canLoadChats || !activeConversationId) {
      if (!activeStoreId) {
        setSelectedConversation(null);
        setIsLoadingThread(false);
      }
      return;
    }

    const controller = new AbortController();
    if (!hasLoadedThread) {
      setIsLoadingThread(true);
    }
    void loadConversationDetail(controller.signal);

    const intervalId = window.setInterval(() => {
      void loadConversationDetail();
    }, 3000);

    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [activeConversationId, activeStoreId, canLoadChats, hasLoadedThread]);

  const markThreadAsRead = useEffectEvent(async () => {
    if (!selectedConversation?.id || !selectedConversation.has_unread || !token) {
      return;
    }

    markConversationUnreadAsRead(selectedConversation.id);
    setSelectedConversation((current) =>
      current && current.id === selectedConversation.id
        ? {
            ...current,
            has_unread: false,
            unread_count: 0,
          }
        : current,
    );
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === selectedConversation.id
          ? {
              ...conversation,
              has_unread: false,
              unread_count: 0,
            }
          : conversation,
      ),
    );

    try {
      const updatedConversation = await markChatConversationRead(selectedConversation.id, {
        apiBase,
        token,
      });

      setSelectedConversation((current) =>
        mergeConversationState(current, updatedConversation),
      );
      setConversations((current) =>
        upsertConversationSummary(current, toConversationSummary(updatedConversation)),
      );
      upsertUnreadFromConversation(updatedConversation);
    } catch (error) {
      logDevWarn("chat", "mark read failed", {
        conversationId: selectedConversation.id,
        message:
          error instanceof Error ? error.message : String(error),
      });
    }
  });

  useEffect(() => {
    if (!selectedConversation?.id || !selectedConversation.has_unread) {
      return;
    }

    void markThreadAsRead();
  }, [
    selectedConversation?.has_unread,
    selectedConversation?.id,
    selectedConversation?.last_message_at,
  ]);

  const handleSelectConversation = (conversation: ChatConversationSummary) => {
    setActiveConversationId(conversation.id);
    setActiveStoreId(conversation.store_id);
    setStorePreview({
      id: conversation.store_id,
      store_name: conversation.store_name,
    });
    setSelectedConversation(null);
    setThreadError("");
    setComposeError("");
    setHasLoadedThread(false);
    markConversationUnreadAsRead(conversation.id);
    setConversations((current) =>
      current.map((item) =>
        item.id === conversation.id
          ? {
              ...item,
              has_unread: false,
              unread_count: 0,
            }
          : item,
      ),
    );
  };

  const handleBackToList = () => {
    setActiveConversationId(null);
    setActiveStoreId(null);
    setSelectedConversation(null);
    setStorePreview(null);
    setThreadError("");
    setComposeError("");
    setHasLoadedThread(false);
  };

  const handleSend = async () => {
    const trimmedDraft = draft.trim();
    const validationMessage = validateChatDraft(draft);

    if (validationMessage) {
      setComposeError(validationMessage);
      return;
    }

    if (!trimmedDraft || isSending || !token) {
      return;
    }

    const targetConversationId = activeConversationId;
    const optimisticTimestamp = new Date().toISOString();
    const clientId = `local-${Date.now()}`;

    setIsSending(true);
    setComposeError("");
    setThreadError("");
    setDraft("");

    if (targetConversationId !== null && currentUserId !== null) {
      const optimisticMessage = buildOptimisticMessage({
        clientId,
        conversationId: targetConversationId,
        createdAt: optimisticTimestamp,
        currentUserId,
        text: trimmedDraft,
      });

      setSelectedConversation((current) =>
        current && current.id === targetConversationId
          ? {
              ...current,
              last_message: trimmedDraft,
              last_message_at: optimisticTimestamp,
              last_message_sender_id: currentUserId,
              updated_at: optimisticTimestamp,
              messages: [...current.messages, optimisticMessage],
            }
          : current,
      );
      setConversations((current) =>
        sortConversations(
          current.map((conversation) =>
            conversation.id === targetConversationId
              ? {
                  ...conversation,
                  last_message: trimmedDraft,
                  last_message_at: optimisticTimestamp,
                  last_message_sender_id: currentUserId,
                  updated_at: optimisticTimestamp,
                  has_unread: false,
                  unread_count: 0,
                }
              : conversation,
          ),
        ),
      );
      markConversationUnreadAsRead(targetConversationId);
    }

    try {
      logDevStart("chat", "send request", {
        mode,
        conversationId: activeConversationId,
        storeId: activeStoreId,
      });
      const conversation =
        activeConversationId !== null
          ? await sendConversationChatMessage(activeConversationId, trimmedDraft, {
              apiBase,
              token,
            })
          : activeStoreId !== null
            ? await sendStoreChatMessage(activeStoreId, trimmedDraft, {
                apiBase,
                token,
              })
            : null;

      if (!conversation) {
        setComposeError("Choose a conversation first.");
        setDraft(trimmedDraft);
        return;
      }

      setSelectedConversation((current) =>
        mergeConversationState(current, conversation),
      );
      setActiveConversationId(conversation.id);
      setActiveStoreId(conversation.store_id);
      setStorePreview({
        id: conversation.store_id,
        store_name: conversation.store_name,
      });
      setConversations((current) =>
        upsertConversationSummary(current, toConversationSummary(conversation)),
      );
      upsertUnreadFromConversation(conversation);
      logDevSuccess("chat", "send request", {
        mode,
        conversationId: conversation.id,
        storeId: conversation.store_id,
      });
    } catch (error) {
      logDevFailure("chat", "send request", error, {
        mode,
        conversationId: activeConversationId,
        storeId: activeStoreId,
      });
      setDraft(trimmedDraft);
      if (targetConversationId !== null) {
        setSelectedConversation((current) =>
          current && current.id === targetConversationId
            ? {
                ...current,
                messages: current.messages.map((message) =>
                  message.clientId === clientId
                    ? {
                        ...message,
                        status: "failed",
                      }
                    : message,
                ),
              }
            : current,
        );
      }
      setComposeError(getChatComposeErrorMessage());
    } finally {
      setIsSending(false);
    }
  };

  const handleChooseRequest = (choice: RequestChoice) => {
    const nextSearchParams = new URLSearchParams(searchParams.toString());

    nextSearchParams.set("request", choice);
    router.push(`/chats?${nextSearchParams.toString()}`);
  };

  if (!sessionReady) {
    return (
      <main className="min-h-[100svh] bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.16),_transparent_28%),linear-gradient(180deg,_#020617_0%,_#0f172a_45%,_#020617_100%)] text-white">
        <div className="mx-auto flex min-h-[100svh] w-full max-w-xl items-center justify-center px-4 py-8">
          <div className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-300 backdrop-blur-xl">
            {APP_MESSAGES.loading}
          </div>
        </div>
      </main>
    );
  }

  if (!isLoggedIn) {
    return (
      <GateCard
        title={mode === "owner" ? "Log in to open store chats" : "Log in to message stores"}
        description={
          mode === "owner"
            ? "Use your store owner account to see customer messages and reply from the inbox."
            : "You need a Neara account before you can start a real conversation with a store."
        }
        actionHref={`/${mode === "owner" ? "owner-login" : "login"}?returnTo=${encodeURIComponent(returnPath)}`}
        actionLabel="Log In"
        secondaryHref="/"
        secondaryLabel="Back Home"
      />
    );
  }

  if (mode === "owner" && !isStoreOwner) {
    return (
      <GateCard
        title="Store inbox is for store owners"
        description="Open chats from a Neara store owner account. Once your store is active, your inbox will appear here."
        actionHref="/profile"
        actionLabel="View Profile"
        secondaryHref="/"
        secondaryLabel="Back Home"
      />
    );
  }

  if (mode === "user" && !isPro) {
    return (
      <GateCard
        title="Upgrade to Pro to start chatting with stores."
        description="Chat is a Pro feature. Upgrade to start conversations with stores."
        actionHref={`/upgrade?returnTo=${encodeURIComponent(returnPath)}`}
        actionLabel="Upgrade Now"
        secondaryHref="/profile"
        secondaryLabel="View Account"
      />
    );
  }

  if (mode === "owner" && !isPro) {
    return (
      <GateCard
        title="Upgrade to Pro to receive and respond to customer messages."
        description="Store owners need Pro to open the inbox, receive customer chats, and reply."
        actionHref={`/upgrade?returnTo=${encodeURIComponent(returnPath)}`}
        actionLabel="Upgrade Now"
        secondaryHref="/profile"
        secondaryLabel="View Account"
      />
    );
  }

  if (shouldShowRequestChoices) {
    const storeBackHref = activeStoreId ? `/store/${activeStoreId}` : "/profile";

    return (
      <main className="min-h-[100svh] bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.16),_transparent_28%),linear-gradient(180deg,_#020617_0%,_#0f172a_45%,_#020617_100%)] text-white">
        <div className="mx-auto flex min-h-[100svh] w-full max-w-xl flex-col px-4 pb-6 pt-6">
          <header className="mb-6">
            <div className="flex items-center gap-3">
              <BackButton
                fallbackHref={storeBackHref}
                className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98]"
              >
                ← Back
              </BackButton>
              <span className="rounded-full border border-sky-300/16 bg-sky-400/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-100">
                {storePreview?.store_name || "Store Request"}
              </span>
            </div>

            <section className="relative mt-5 overflow-hidden rounded-[34px] border border-white/10 bg-[#0f172a]/88 px-5 py-6 shadow-[0_32px_90px_rgba(2,6,23,0.55)] backdrop-blur-xl">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(59,130,246,0.22),_transparent_36%),radial-gradient(circle_at_bottom_left,_rgba(14,165,233,0.12),_transparent_34%)]" />
              <div className="relative">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-200">
                  Neara Request
                </p>
                <h1 className="mt-3 text-[2.1rem] font-semibold leading-tight text-white">
                  What do you want to do?
                </h1>
                <p className="mt-3 max-w-md text-sm text-slate-300">
                  Pick the fastest way to start the conversation.
                </p>
              </div>
            </section>
          </header>

          {(productName || productPriceLabel) ? (
            <section className="relative mb-5 overflow-hidden rounded-[30px] border border-white/10 bg-[#111827]/82 p-5 shadow-[0_24px_70px_rgba(2,6,23,0.46)] backdrop-blur-xl">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(255,255,255,0.08),_transparent_28%)]" />
              <div className="relative">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                  Product attached
                </p>
                <div className="mt-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-xl font-semibold text-white">
                      {productName || "Selected product"}
                    </p>
                    {variantName ? (
                      <p className="mt-1 text-sm text-slate-300">{variantName}</p>
                    ) : null}
                  </div>
                  {productPriceLabel ? (
                    <span className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-sm font-semibold text-white">
                      {productPriceLabel}
                    </span>
                  ) : null}
                </div>
              </div>
            </section>
          ) : null}

          <section className="space-y-3">
            <RequestChoiceButton
              choice="availability"
              eyebrow="Quick stock check"
              description="Ask if the item is still available before you leave."
              title="Check Availability"
              message="Hi, is this product still available?"
              onClick={() => handleChooseRequest("availability")}
            />
            <RequestChoiceButton
              choice="reserve"
              eyebrow="Hold it for me"
              description="Tell the store you want the item kept aside for pickup."
              title="Reserve Product"
              message="Hi, can you reserve this product for me? I'll be there soon."
              onClick={() => handleChooseRequest("reserve")}
            />
            <RequestChoiceButton
              choice="question"
              eyebrow="Need more detail?"
              description="Start a quick product question without typing from scratch."
              title="Ask Question"
              message="Hi, I have a question about this product."
              onClick={() => handleChooseRequest("question")}
            />
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[100svh] bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.16),_transparent_28%),linear-gradient(180deg,_#020617_0%,_#0f172a_45%,_#020617_100%)] text-white">
      <div className="mx-auto flex min-h-[100svh] w-full max-w-6xl flex-col px-4 pb-6 pt-6">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BackButton
              fallbackHref={mode === "owner" ? "/profile?view=settings" : "/profile"}
              className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98]"
            >
              ← Back
            </BackButton>
            <SectionHeader
              title={mode === "owner" ? "Inbox" : "Chats"}
              subtitle={mode === "owner" ? "Store owner inbox" : "Pro store chat"}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {mode === "owner" && isPro ? (
              <Link
                href="/chats"
                className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98]"
              >
                Chats
              </Link>
            ) : null}
            {mode === "user" && isStoreOwner && isPro ? (
              <Link
                href="/store/chats"
                className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98]"
              >
                Inbox
              </Link>
            ) : null}
            <Link
              href="/profile"
              className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98]"
            >
              Profile
            </Link>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <section
            className={`${showListOnMobile ? "block" : "hidden"} lg:block min-h-0 rounded-[30px] border border-white/10 bg-white/[0.05] p-4 shadow-[0_30px_80px_rgba(2,6,23,0.52)] backdrop-blur-xl`}
          >
            <div className="mb-4">
              <SectionHeader
                title={mode === "owner" ? "Customers" : "Stores"}
                subtitle={
                  mode === "owner"
                    ? "Open any customer thread to reply."
                    : "Your real store conversations live here."
                }
                action={
                  totalUnreadCount > 0 ? (
                    <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                      {totalUnreadCount > 9 ? "9+" : totalUnreadCount}
                    </span>
                  ) : null
                }
              />
            </div>

            {shouldShowListError ? (
              <InlineNotice className="mb-3 rounded-2xl px-4 py-3">
                {listError}
              </InlineNotice>
            ) : null}

            {isLoadingList ? (
              <div className="space-y-3" aria-hidden="true">
                {[0, 1, 2].map((index) => (
                  <div
                    key={index}
                    className="rounded-[24px] border border-white/8 bg-white/[0.04] px-4 py-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="h-4 w-28 rounded-full bg-white/10" />
                        <div className="mt-3 h-3 w-16 rounded-full bg-white/10" />
                      </div>
                      <div className="mt-1 h-3 w-12 rounded-full bg-white/10" />
                    </div>
                    <div className="mt-4 h-3 w-4/5 rounded-full bg-white/10" />
                  </div>
                ))}
              </div>
            ) : shouldShowListError ? null : conversations.length > 0 ? (
              <div className="space-y-3">
                {conversations.map((conversation) => {
                  const isActive = activeConversationId === conversation.id;
                  const unreadCount = unreadCountByConversation[conversation.id] ?? 0;

                  return (
                    <button
                      key={conversation.id}
                      type="button"
                      onClick={() => handleSelectConversation(conversation)}
                      className={`w-full rounded-[24px] border px-4 py-4 text-left transition ${
                        isActive
                          ? "border-sky-400/35 bg-sky-400/12 shadow-[0_18px_40px_rgba(14,165,233,0.14)]"
                          : "border-white/8 bg-white/[0.04] hover:border-white/15 hover:bg-white/[0.07]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-semibold text-white">
                              {mode === "owner"
                                ? conversation.user_name
                                : conversation.store_name}
                            </p>
                            {unreadCount > 0 ? (
                              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                                {unreadCount > 9 ? "9+" : unreadCount}
                              </span>
                            ) : null}
                          </div>
                          {mode === "owner" ? (
                            <p className="mt-1 text-xs text-slate-400">
                              {conversation.store_name}
                            </p>
                          ) : null}
                        </div>
                        <span className="text-xs text-slate-500">
                          {formatListTime(
                            conversation.last_message_at || conversation.updated_at,
                          )}
                        </span>
                      </div>

                      <p className="mt-3 line-clamp-2 text-sm text-slate-300">
                        {conversation.last_message || "No messages yet."}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                title="No conversations yet"
                className="rounded-[24px] border border-white/8 bg-white/[0.04] px-4 py-5"
              />
            )}
          </section>

          <section
            className={`${showListOnMobile ? "hidden" : "flex"} lg:flex min-h-0 flex-col overflow-hidden rounded-[30px] border border-white/10 bg-white/[0.05] shadow-[0_30px_80px_rgba(2,6,23,0.52)] backdrop-blur-xl`}
          >
            <div className="border-b border-white/10 px-4 py-4 sm:px-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-3">
                    {showListOnMobile ? null : (
                      <button
                        type="button"
                        onClick={handleBackToList}
                        className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98] lg:hidden"
                      >
                        All Chats
                      </button>
                    )}
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                        {mode === "owner" ? "Conversation" : "Store Thread"}
                      </p>
                      <h2 className="mt-1 truncate text-2xl font-semibold text-white">
                        {activeTitle}
                      </h2>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-slate-300">{activeMeta}</p>
                  {mode === "user" && hasThreadTarget && (contextLabel || productPriceLabel) ? (
                    <div className="mt-3 rounded-[24px] border border-sky-400/18 bg-sky-400/10 px-4 py-3">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-100">
                        Product Context
                      </p>
                      <div className="mt-2 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">
                            {productName || contextLabel}
                          </p>
                          {variantName ? (
                            <p className="mt-1 text-xs text-sky-100/80">{variantName}</p>
                          ) : null}
                        </div>
                        {productPriceLabel ? (
                          <span className="rounded-full border border-white/10 bg-white/10 px-3 py-1 text-xs font-semibold text-white">
                            {productPriceLabel}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div ref={threadViewportRef} className="flex-1 overflow-y-auto px-4 py-5 sm:px-5">
              {shouldShowThreadError ? (
                <InlineNotice className="rounded-2xl px-4 py-3">
                  {threadError}
                </InlineNotice>
              ) : null}

              {isLoadingThread ? (
                <div className="space-y-3" aria-hidden="true">
                  {[0, 1, 2].map((index) => (
                    <div
                      key={index}
                      className={`max-w-[80%] rounded-3xl px-4 py-3 ${
                        index === 1
                          ? "ml-auto bg-white/90 text-slate-950"
                          : "bg-white/[0.06] text-white"
                      }`}
                    >
                      <div className="h-3 w-40 rounded-full bg-black/10" />
                      <div className="mt-2 h-3 w-24 rounded-full bg-black/10" />
                    </div>
                  ))}
                </div>
              ) : selectedConversation?.messages.length ? (
                <div className="space-y-3">
                  {selectedConversation.messages.map((message) => {
                    const isOwnMessage =
                      currentUserId !== null && message.sender_id === currentUserId;

                    return (
                      <div
                        key={message.id}
                        className={`max-w-[88%] rounded-3xl px-4 py-3 text-sm shadow-lg ${
                          isOwnMessage
                            ? "ml-auto bg-white text-slate-950"
                            : "bg-slate-950/80 text-slate-100 ring-1 ring-white/10"
                        }`}
                      >
                        <p>{message.text}</p>
                        <p
                          className={`mt-2 text-[11px] ${
                            isOwnMessage ? "text-slate-500" : "text-slate-400"
                          }`}
                        >
                          {isOwnMessage
                            ? "You"
                            : mode === "owner"
                              ? selectedConversation.user_name
                              : selectedConversation.store_name}{" "}
                          • {formatBubbleTime(message.created_at)}
                          {isOwnMessage
                            ? ` • ${
                                message.status === "sending"
                                  ? "sending..."
                                  : message.status
                              }`
                            : ""}
                        </p>
                      </div>
                    );
                  })}

                  {showPendingReplyNote && activeUnreadCount === 0 ? (
                    <InlineNotice tone="success" className="rounded-2xl px-4 py-3">
                      The store will get back to you shortly.
                    </InlineNotice>
                  ) : null}
                </div>
              ) : hasThreadTarget ? (
                <EmptyState
                  title={
                    mode === "owner"
                      ? "Messages from customers will appear here."
                      : "No messages yet. Send the first real message to this store."
                  }
                  className="rounded-[28px] border border-white/8 bg-white/[0.04] px-5 py-6"
                />
              ) : (
                <EmptyState
                  title={
                    mode === "owner"
                      ? "Choose a conversation from the inbox to read and reply."
                      : "Choose a conversation or open a store to start chatting."
                  }
                  className="rounded-[28px] border border-white/8 bg-white/[0.04] px-5 py-6"
                />
              )}
            </div>

            <div className="border-t border-white/10 px-4 py-4 sm:px-5">
              {composeError ? (
                <InlineNotice className="mb-3 rounded-2xl px-4 py-3">
                  {composeError}
                </InlineNotice>
              ) : null}

              <div className="rounded-[28px] border border-white/10 bg-slate-950/70 p-3">
                <div className="flex items-end gap-3">
                  <TextField
                    id={`chat-draft-${mode}`}
                    value={draft}
                    onChange={setDraft}
                    hideLabel
                    label="Message"
                    placeholder={
                      mode === "owner"
                        ? "Reply to this customer"
                        : hasThreadTarget
                          ? "Type your message"
                          : "Select a chat first"
                    }
                    shellClassName="min-h-10 flex-1 rounded-2xl border border-white/10 bg-transparent px-1 py-0 shadow-none focus-within:border-sky-400/40 focus-within:bg-transparent focus-within:shadow-none"
                    inputClassName="text-[15px] text-white placeholder:text-slate-500"
                    disabled={isSending || !hasThreadTarget}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void handleSend();
                      }
                    }}
                  />
                  <Button
                    onClick={handleSend}
                    disabled={!draft.trim() || isSending || !hasThreadTarget}
                    className="flex h-11 items-center justify-center rounded-full px-5"
                  >
                    {isSending ? "Sending..." : "Send"}
                  </Button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
