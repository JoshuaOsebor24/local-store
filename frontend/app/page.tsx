"use client";

import Link from "next/link";
import nextDynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import type { Store } from "./components/HomeMap";
import EmptyState from "./components/EmptyState";
import ErrorBoundary from "./components/ErrorBoundary";
import InlineNotice from "./components/InlineNotice";
import OnboardingHint from "./components/OnboardingHint";
import SectionErrorFallback from "./components/SectionErrorFallback";
import SectionHeader from "./components/SectionHeader";
import SideNavigationDrawer from "./components/SideNavigationDrawer";
import TextField from "./components/TextField";
import { apiRequest, getApiBase } from "./lib/apiBase";
import {
  logDevFailure,
  logDevInfo,
  logDevStart,
  logDevSuccess,
} from "./lib/devLogger";
import { useAuthState } from "./lib/auth";
import { fetchChatConversations, type ChatRole } from "./lib/chat";
import {
  resetChatUnreadState,
  syncUnreadFromConversations,
  useChatUnreadState,
} from "./lib/chatUnread";
import { useOnboardingHint } from "./lib/onboardingHints";
import { fetchOwnerStores, type OwnerStore } from "./lib/ownerStore";
import {
  buildGoogleMapsDirectionsUrl,
  buildStorePreviewHref,
  toFocusCoordinates,
} from "./lib/storeMapLinks";
import { getAuthRoleCapabilities } from "./lib/roles";
import { updateStoredUser } from "./lib/session";
import { prefetchStorePageData } from "./lib/stores";
import { areStoreOwnerFeaturesEnabled } from "./lib/testMode";

const HomeMap = nextDynamic(() => import("./components/HomeMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.16),_transparent_46%),linear-gradient(180deg,_#020617_0%,_#020617_100%)]">
      <div className="rounded-2xl border border-white/10 bg-slate-950/82 px-4 py-3 text-sm text-slate-200 shadow-[0_18px_50px_rgba(0,0,0,0.32)] backdrop-blur-xl">
        Loading map...
      </div>
    </div>
  ),
});

export const dynamic = "force-dynamic";

type SheetLevel = "collapsed" | "mid" | "full";

type RecentStore = { id: string; name: string; subtitle?: string };
type SearchResult = {
  id?: number | string;
  store_id?: number | string;
  storeId?: number | string;
  storeid?: number | string;
  product_id?: number | string;
  variant_id?: number | string;
  store?: { id?: number | string } | string;
  store_name?: string;
  category?: string;
  address?: string;
  latitude?: number | string;
  longitude?: number | string;
  verified?: boolean;
  image_url?: string | null;
  product_name?: string;
  product?: string;
  variant_name?: string;
  price?: number | string;
  distance?: string;
  distance_km?: number;
  match_source?: "store" | "product" | "variant" | null;
};

type ModalResult = {
  key: string;
  storeId: string | number;
  store: string;
  category?: string;
  address?: string;
  latitude?: string | number;
  longitude?: string | number;
  verified?: boolean;
  imageUrl?: string | null;
  product?: string;
  price?: string | number;
  distance?: string;
};

function normalizeSearchQuery(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

const HOME_SEARCH_DEBOUNCE_MS = 350;
const HOME_SEARCH_MIN_LEN = 2;

function resolveSearchStoreId(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }

  return null;
}

function HomeSearchResultsSection({
  handleOpenStore,
  handleShowResultOnMap,
  modalError,
  modalLoading,
  modalResults,
  warmStorePage,
}: {
  handleOpenStore: (storeId: string | number) => void;
  handleShowResultOnMap: (item: ModalResult) => void;
  modalError: string;
  modalLoading: boolean;
  modalResults: ModalResult[];
  warmStorePage: (storeId: string | number) => void;
}) {
  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
        <span>Results</span>
        {modalLoading ? <span className="text-blue-200">Loading...</span> : null}
      </div>
      {modalLoading ? (
        <EmptyState
          title="Loading..."
          className="rounded-xl border border-white/10 bg-white/5 px-3 py-2"
        />
      ) : modalError ? (
        <InlineNotice className="mt-0 rounded-xl border-white/10 px-3 py-2">
          Couldn’t load results
        </InlineNotice>
      ) : modalResults.length === 0 ? (
        <EmptyState
          title="No results found"
          className="rounded-xl border border-white/10 bg-white/5 px-3 py-2"
        />
      ) : (
        <div className="space-y-2">
          {modalResults.map((item, idx) => (
            <div
              key={item.key}
              className="fade-slide-card rounded-2xl bg-white/5 px-4 py-3.5 text-sm text-white ring-1 ring-white/10"
              style={{ animationDelay: `${idx * 90}ms` }}
            >
              {(() => {
                const directionsUrl = buildGoogleMapsDirectionsUrl(item);

                return (
                  <>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between text-left transition active:scale-[0.99]"
                      onMouseEnter={() => warmStorePage(item.storeId)}
                      onFocus={() => warmStorePage(item.storeId)}
                      onClick={() => handleOpenStore(item.storeId)}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <div className="truncate text-[15px] font-semibold text-white">
                            {item.store}
                          </div>
                          {item.verified ? (
                            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                              Verified
                            </span>
                          ) : null}
                        </div>
                        {item.product ? (
                          <div className="truncate text-[12px] text-slate-300">
                            {item.product}
                          </div>
                        ) : null}
                      </div>
                      <div className="ml-3 flex flex-col items-end text-xs text-slate-300">
                        {item.distance ? <span>{item.distance}</span> : null}
                        {item.price ? (
                          <span className="font-semibold text-blue-200">
                            ₦{Number(item.price).toLocaleString()}
                          </span>
                        ) : null}
                      </div>
                    </button>

                    <div className="mt-4 flex gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleShowResultOnMap(item)}
                        className="flex-1 rounded-xl bg-white/10 px-3 py-2.5 text-[12px] font-semibold leading-none text-white transition active:scale-[0.98]"
                      >
                        Show in map
                      </button>
                      {directionsUrl ? (
                        <a
                          href={directionsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 rounded-xl bg-blue-500/20 px-3 py-2.5 text-center text-[12px] font-semibold leading-none text-blue-100 transition active:scale-[0.98]"
                        >
                          Get directions
                        </a>
                      ) : (
                        <span className="flex-1 rounded-xl bg-slate-800/70 px-3 py-2.5 text-center text-[12px] font-semibold leading-none text-slate-400">
                          Pin needed
                        </span>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function HomeContent() {
  const authState = useAuthState();
  const roleCapabilities = getAuthRoleCapabilities(authState);
  const [viewportHeight, setViewportHeight] = useState(800);
  const [sheetHeight, setSheetHeight] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [modalResults, setModalResults] = useState<ModalResult[]>([]);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState("");
  const modalRequestId = useRef(0);
  const modalSearchCacheRef = useRef(new Map<string, ModalResult[]>());
  const [selectedStore, setSelectedStore] = useState<Store | null>(null);
  const [dismissedFocusStoreId, setDismissedFocusStoreId] = useState<string | null>(null);
  const [recentStores, setRecentStores] = useState<RecentStore[]>([]);
  const [ownerStore, setOwnerStore] = useState<OwnerStore | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const focusStoreId = searchParams.get("focusStore");
  const focusStoreLat = searchParams.get("lat");
  const focusStoreLng = searchParams.get("lng");
  const previewMode = searchParams.get("preview");
  const sheetParam = searchParams.get("sheet");
  const isMapPreviewMode = previewMode === "true" && Boolean(focusStoreId);
  const authToken = authState.token;
  const isStoreOwner = roleCapabilities.isStoreOwner;
  const isAdmin = roleCapabilities.isAdmin;
  const userName = String(authState.user?.name || "").trim();
  const profileHref = roleCapabilities.isAuthenticated ? "/profile" : "/register";
  const { totalUnreadCount } = useChatUnreadState();
  const unreadChatRole: ChatRole = isStoreOwner ? "owner" : "user";
  const canSyncUnread =
    authState.hydrated &&
    roleCapabilities.isAuthenticated &&
    roleCapabilities.canUseProFeatures &&
    Boolean(authToken);

  useEffect(() => {
    console.log("Home page loaded", {
      path: "/",
      loadedAt: new Date().toISOString(),
    });
  }, []);

  useEffect(() => {
    if (!canSyncUnread || !authToken) {
      resetChatUnreadState();
      return;
    }

    let isDisposed = false;

    const loadUnreadState = async () => {
      try {
        logDevStart("chat", "unread sync request", {
          role: unreadChatRole,
        });
        const conversations = await fetchChatConversations(unreadChatRole, {
          token: authToken,
        });

        if (isDisposed) {
          return;
        }

        syncUnreadFromConversations(conversations);
        logDevSuccess("chat", "unread sync request", {
          role: unreadChatRole,
          totalUnreadCount: conversations.reduce(
            (sum, conversation) =>
              sum + (conversation.unread_count && conversation.unread_count > 0
                ? conversation.unread_count
                : conversation.has_unread
                  ? 1
                  : 0),
            0,
          ),
        });
      } catch (error) {
        if (isDisposed) {
          return;
        }

        logDevFailure("chat", "unread sync request", error, {
          role: unreadChatRole,
        });
      }
    };

    void loadUnreadState();
    const intervalId = window.setInterval(() => {
      void loadUnreadState();
    }, 15000);

    return () => {
      isDisposed = true;
      window.clearInterval(intervalId);
    };
  }, [authToken, canSyncUnread, unreadChatRole]);

  const focusCoordinates = useMemo(() => {
    const lat = Number(focusStoreLat);
    const lng = Number(focusStoreLng);

    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return null;
    }

    return { lat, lng };
  }, [focusStoreLat, focusStoreLng]);

  const selectedStoreCoordinates = useMemo(() => {
    if (!selectedStore || isMapPreviewMode) {
      return null;
    }

    return toFocusCoordinates(selectedStore.latitude, selectedStore.longitude);
  }, [isMapPreviewMode, selectedStore]);

  useEffect(() => {
    setDismissedFocusStoreId(null);
  }, [focusStoreId]);
  const { isVisible: isMenuHintVisible, dismiss: dismissMenuHint } =
    useOnboardingHint("home-nav-menu", {
      enabled: !isMapPreviewMode && !isMenuOpen,
      autoHideMs: 4200,
      delayMs: 520,
    });
  const { isVisible: isSearchHintVisible, dismiss: dismissSearchHint } =
    useOnboardingHint("home-search", {
      enabled: !isMapPreviewMode && !searchOpen,
      autoHideMs: 4600,
      delayMs: 900,
    });

  const handleSearchSubmit = () => {
    const trimmed = normalizeSearchQuery(searchValue);
    if (!trimmed) return;

    logDevInfo("search", "query submitted", {
      query: trimmed,
      source: "home-page",
    });
    dismissSearchHint();
    setSearchOpen(false);
    router.push(`/search?query=${encodeURIComponent(trimmed)}`);
  };

  // Inline search inside the home overlay (map modal)
  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++modalRequestId.current;
    const trimmed = normalizeSearchQuery(searchValue);
    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();

    if (!trimmed) {
      setModalResults([]);
      setModalLoading(false);
      setModalError("");
      return () => controller.abort();
    }

    if (trimmed.length < HOME_SEARCH_MIN_LEN) {
      setModalLoading(false);
      setModalError("");
      setModalResults([]);
      return () => controller.abort();
    }

    const cachedResults = modalSearchCacheRef.current.get(trimmed.toLowerCase());
    if (cachedResults) {
      setModalResults(cachedResults);
      setModalLoading(false);
      setModalError("");
      logDevInfo("search", "cache hit", {
        query: trimmed,
        source: "home-preview",
        result_count: cachedResults.length,
      });
      return () => controller.abort();
    }

    const timer = setTimeout(async () => {
      try {
        setModalLoading(true);
        setModalError("");
        setModalResults([]);

        const params = new URLSearchParams();
        params.set("query", trimmed);
        params.set("limit", "6");
        params.set("preview", "1");
        const requestPath = `/search?${params.toString()}`;

        logDevStart("search", "request", {
          query: trimmed,
          source: "home-preview",
          requestId,
          requestPath,
          requestUrl: `${getApiBase()}${requestPath}`,
        });

        let fetched = false;
        let lastError: string | null = null;

        try {
          const result = await apiRequest<{
            message?: string;
            results?: SearchResult[];
          }>(requestPath, {
            requestKind: "search-preview",
            signal: controller.signal,
          });

          if (!result.success) {
            throw new Error(result.error);
          }

          const data = result.data;
          if (!data || !Array.isArray(data.results)) {
            if (modalRequestId.current === requestId) {
              setModalResults([]);
              setModalError("");
            }
            return;
          }
            const normalized = data.results.map(
              (item: SearchResult, index: number): ModalResult => {
                const storeId =
                  item.store_id ??
                  item.storeId ??
                  (typeof item.store === "object" && item.store !== null
                    ? item.store.id
                    : undefined) ??
                  item.storeid ??
                  item.id ??
                  index;
                const storeName =
                  item.store_name ||
                  (typeof item.store === "string" ? item.store : "") ||
                  "Store";
                const productLabel =
                  item.product_name ||
                  item.product ||
                  item.variant_name ||
                  (item.match_source === "store" ? item.category || "Store match" : "");
                const resultKey = [
                  String(storeId),
                  String(item.product_id ?? (productLabel || "product")),
                  String(item.variant_id ?? item.variant_name ?? "base"),
                  String(index),
                ].join("-");

                return {
                  key: resultKey,
                  storeId,
                  store: storeName,
                  category: item.category || "Store",
                  address: item.address,
                  latitude: item.latitude,
                  longitude: item.longitude,
                  verified: Boolean(item.verified),
                  imageUrl: item.image_url || null,
                  product: productLabel,
                  price: item.price,
                  distance:
                    item.distance ||
                    (typeof item.distance_km === "number"
                      ? `${item.distance_km.toFixed(2)} km away`
                      : ""),
                };
              },
            );
            if (modalRequestId.current === requestId) {
              modalSearchCacheRef.current.set(trimmed.toLowerCase(), normalized);
              setModalResults(normalized);
              fetched = true;
              setModalLoading(false);
              const responseDurationMs =
                (typeof performance !== "undefined" ? performance.now() : Date.now()) -
                startedAt;
              logDevSuccess("search", "results", {
                query: trimmed,
                source: "home-preview",
                requestId,
                requestUrl: result.url,
                status: result.status,
                duration_ms: Number(responseDurationMs.toFixed(1)),
                result_count: normalized.length,
              });
            }
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            return;
          }
          const message =
            err instanceof Error ? err.message : lastError || String(err);
          lastError = message || lastError;
        }
        if (!fetched && modalRequestId.current === requestId) {
          logDevFailure("search", "request", lastError || "Unknown search failure", {
            query: trimmed,
            source: "home-preview",
            requestId,
          });
          setModalError("Couldn't load results. Try again.");
        }
      } finally {
        if (modalRequestId.current === requestId) {
          setModalLoading(false);
        }
      }
    }, HOME_SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchValue]);

  useEffect(() => {
    if (!authState.hydrated) {
      return;
    }

    logDevInfo("auth", "home state synced", {
      hasAuthToken: Boolean(authToken),
      isAdmin,
      isStoreOwner,
      primaryStoreId: authState.user?.primary_store_id ?? null,
      roles: Array.isArray(authState.user?.roles) ? authState.user.roles : [],
      storeOwnerFeaturesEnabled: areStoreOwnerFeaturesEnabled(),
    });
  }, [authState.hydrated, authState.user, authToken, isAdmin, isStoreOwner]);

  useEffect(() => {
    if (!authState.hydrated || roleCapabilities.canAccessDashboard || isMapPreviewMode) {
      return;
    }

    router.replace("/register");
  }, [authState.hydrated, isMapPreviewMode, roleCapabilities.canAccessDashboard, router]);

  useEffect(() => {
    const storeOwnerFeaturesEnabled = areStoreOwnerFeaturesEnabled();

    if (!authToken) {
      setOwnerStore(null);
      logDevInfo("store", "owner fetch skipped", {
        reason: "home-page",
        cause: "missing-auth-token",
      });
      return;
    }

    if (!storeOwnerFeaturesEnabled) {
      setOwnerStore(null);
      logDevInfo("store", "owner fetch skipped", {
        reason: "home-page",
        cause: "store-owner-features-disabled-in-test-mode",
      });
      return;
    }

    if (!isStoreOwner) {
      setOwnerStore(null);
      logDevInfo("store", "owner fetch skipped", {
        reason: "home-page",
        cause: "user-is-not-store-owner",
      });
      return;
    }

    const controller = new AbortController();

    const loadOwnerStore = async () => {
      try {
        logDevStart("store", "owner fetch", {
          reason: "home-page",
          hasAuthToken: Boolean(authToken),
          isStoreOwner,
          storeOwnerFeaturesEnabled,
        });

        const result = await fetchOwnerStores({
          apiBase: undefined,
          reason: "home-page",
          signal: controller.signal,
          token: authToken,
        });

        if (result.status === "ok" && result.stores.length > 0) {
          setOwnerStore(result.stores[0]);
          updateStoredUser({
            isStoreOwner: true,
            primary_store_id: result.stores[0]?.id ?? null,
          });
          logDevSuccess("store", "owner fetch", {
            reason: "home-page",
            status: result.status,
            storeCount: result.stores.length,
          });
          return;
        }

        setOwnerStore(null);
        updateStoredUser({
          isStoreOwner: false,
          primary_store_id: null,
        });
        logDevSuccess("store", "owner fetch", {
          reason: "home-page",
          status: result.status,
          storeCount: result.stores.length,
        });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        logDevFailure("store", "owner fetch", error, {
          hasAuthToken: Boolean(authToken),
          isStoreOwner,
          storeOwnerFeaturesEnabled,
        });
        setOwnerStore(null);
      }
    };

    void loadOwnerStore();

    return () => {
      controller.abort();
    };
  }, [authToken, isStoreOwner]);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const shouldLockViewport = searchOpen || isMenuOpen;

    // remember previous styles so we can restore exactly
    const prev = {
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyWidth: body.style.width,
      htmlOverflow: html.style.overflow,
    };

    // Prevent page scroll only while the search modal is open (keyboard safe on iOS)
    const preventScroll = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("#home-search-modal")) return;
      if (target && target.closest("#home-side-drawer")) return;
      e.preventDefault();
    };

    if (shouldLockViewport) {
      const scrollY = window.scrollY;
      body.style.overflow = "hidden";
      body.style.position = "fixed";
      body.style.top = `-${scrollY}px`;
      body.style.width = "100%";
      html.style.overflow = "hidden";
      document.addEventListener("touchmove", preventScroll, { passive: false });
    } else {
      const scrollY = body.style.top ? -parseInt(body.style.top, 10) : 0;
      body.style.overflow = prev.bodyOverflow;
      body.style.position = prev.bodyPosition;
      body.style.top = prev.bodyTop;
      body.style.width = prev.bodyWidth;
      html.style.overflow = prev.htmlOverflow;
      if (scrollY) window.scrollTo(0, scrollY);
    }

    return () => {
      document.removeEventListener("touchmove", preventScroll);
      body.style.overflow = prev.bodyOverflow;
      body.style.position = prev.bodyPosition;
      body.style.top = prev.bodyTop;
      body.style.width = prev.bodyWidth;
      html.style.overflow = prev.htmlOverflow;
    };
  }, [isMenuOpen, searchOpen]);
  const startYRef = useRef(0);
  const startHeightRef = useRef(0);

  useEffect(() => {
    const updateViewportHeight = () => {
      const nextHeight = window.innerHeight;
      setViewportHeight(nextHeight);
    };

    updateViewportHeight();
    window.addEventListener("resize", updateViewportHeight);

    return () => {
      window.removeEventListener("resize", updateViewportHeight);
    };
  }, []);

  useEffect(() => {
    if (!isMapPreviewMode) return;
    setIsMenuOpen(false);
  }, [isMapPreviewMode]);

  useEffect(() => {
    if (!isMenuOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isMenuOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem("recentStores");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setRecentStores(
            parsed
              .map((item) => ({
                id: String(item.id),
                name: item.name || item.store_name || "",
                subtitle: item.subtitle || item.category || "",
              }))
              .filter((x) => x.name),
          );
        }
      }
    } catch (e) {
      console.warn("Failed to load recentStores", e);
    }
  }, []);

  const snapPoints = useMemo(() => {
    const collapsed = 118;
    const mid = Math.round(viewportHeight * 0.5);
    const full = Math.round(viewportHeight * 0.78);

    return { collapsed, mid, full };
  }, [viewportHeight]);

  useEffect(() => {
    if (!sheetHeight) {
      setSheetHeight(snapPoints.mid);
    }
  }, [sheetHeight, snapPoints.mid]);

  useEffect(() => {
    if (sheetParam === "full") {
      setSheetHeight(snapPoints.full);
    }
  }, [sheetParam, snapPoints.full]);

  const handlePreviewBack = useCallback(() => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }

    if (focusStoreId) {
      router.push(`/store/${focusStoreId}`);
      return;
    }

    router.push("/");
  }, [focusStoreId, router]);

  const openMenu = useCallback(() => {
    dismissMenuHint();
    setSearchOpen(false);
    console.log("Navigation drawer opened");
    setIsMenuOpen(true);
  }, [dismissMenuHint]);

  const closeMenu = useCallback(() => {
    setIsMenuOpen(false);
  }, []);

  const navigateFromMenu = useCallback(
    (href: string) => {
      setIsMenuOpen(false);
      router.push(href);
    },
    [router],
  );

  const handleOpenSettings = useCallback(() => {
    navigateFromMenu(
      profileHref === "/profile" ? "/profile?view=settings" : "/register",
    );
  }, [navigateFromMenu, profileHref]);

  const handlePreviewStoreSelect = useCallback(
    (store: Store) => {
      if (!focusStoreId || String(store.id) !== String(focusStoreId)) {
        return;
      }

      if (dismissedFocusStoreId && String(store.id) === dismissedFocusStoreId) {
        return;
      }

      setSelectedStore(store);
    },
    [dismissedFocusStoreId, focusStoreId],
  );

  const handleStoreCardSelect = useCallback(
    (store: Store) => {
      if (focusStoreId && String(store.id) === String(focusStoreId) && dismissedFocusStoreId) {
        setDismissedFocusStoreId(null);
      }

      setSelectedStore(store);
    },
    [dismissedFocusStoreId, focusStoreId],
  );

  const handleCloseSelectedStore = useCallback(() => {
    if (focusStoreId && selectedStore && String(selectedStore.id) === String(focusStoreId)) {
      setDismissedFocusStoreId(String(selectedStore.id));
    }

    setSelectedStore(null);
  }, [focusStoreId, selectedStore]);

  const clampHeight = useCallback(
    (value: number) => {
      return Math.min(snapPoints.full, Math.max(snapPoints.collapsed, value));
    },
    [snapPoints],
  );

  const nearestSnapPoint = useCallback(
    (height: number): SheetLevel => {
      const distances = [
        {
          key: "collapsed" as const,
          value: Math.abs(height - snapPoints.collapsed),
        },
        { key: "mid" as const, value: Math.abs(height - snapPoints.mid) },
        { key: "full" as const, value: Math.abs(height - snapPoints.full) },
      ];

      distances.sort((a, b) => a.value - b.value);
      return distances[0].key;
    },
    [snapPoints],
  );

  const setSheetToLevel = useCallback(
    (level: SheetLevel) => {
      if (level === "collapsed") setSheetHeight(snapPoints.collapsed);
      if (level === "mid") setSheetHeight(snapPoints.mid);
      if (level === "full") setSheetHeight(snapPoints.full);
    },
    [snapPoints],
  );

  const handleOpenStore = useCallback(
    (storeId: string | number) => {
      const normalizedStoreId = resolveSearchStoreId(storeId);

      if (!normalizedStoreId) {
        logDevFailure("search", "navigation", "Missing store id", {
          source: "home-preview",
          storeId,
        });
        return;
      }

      setSearchOpen(false);
      void prefetchStorePageData(normalizedStoreId);
      router.prefetch(`/store/${normalizedStoreId}`);
      router.push(`/store/${normalizedStoreId}`);
    },
    [router],
  );

  const warmStorePage = useCallback(
    (storeId: string | number) => {
      void prefetchStorePageData(storeId);
      router.prefetch(`/store/${storeId}`);
    },
    [router],
  );

  const handleShowResultOnMap = useCallback(
    (item: ModalResult) => {
      const numericStoreId = Number(item.storeId);

      if (Number.isNaN(numericStoreId)) {
        return;
      }

      setSearchOpen(false);
      setSelectedStore(null);
      setSheetToLevel("collapsed");
      router.replace(buildStorePreviewHref(item));
    },
    [router, setSheetToLevel],
  );

  const startDrag = useCallback(
    (clientY: number) => {
      setIsDragging(true);
      startYRef.current = clientY;
      startHeightRef.current = sheetHeight;
    },
    [sheetHeight],
  );

  const onPointerMove = useCallback(
    (clientY: number) => {
      if (!isDragging) return;

      const delta = startYRef.current - clientY;
      const nextHeight = clampHeight(startHeightRef.current + delta);
      setSheetHeight(nextHeight);
    },
    [clampHeight, isDragging],
  );

  const endDrag = useCallback(() => {
    if (!isDragging) return;

    setIsDragging(false);
    setSheetToLevel(nearestSnapPoint(sheetHeight));
  }, [isDragging, nearestSnapPoint, sheetHeight, setSheetToLevel]);

  useEffect(() => {
    const handleMouseMove = (event: MouseEvent) => {
      onPointerMove(event.clientY);
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (!isDragging) return;

      event.preventDefault();
      event.stopPropagation();
      onPointerMove(event.touches[0].clientY);
    };

    const handleMouseUp = () => {
      endDrag();
    };

    const handleTouchEnd = () => {
      endDrag();
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    window.addEventListener("touchend", handleTouchEnd);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, [isDragging, sheetHeight, snapPoints, onPointerMove, endDrag]);

  const contentVisible = sheetHeight > 220;

  if (!authState.hydrated && !isMapPreviewMode) {
    return (
      <main className="flex min-h-[100svh] items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.16),_transparent_46%),linear-gradient(180deg,_#020617_0%,_#020617_100%)] px-4 text-white">
        <div className="rounded-full border border-white/10 bg-[#111827]/80 px-4 py-2 text-sm text-slate-200 backdrop-blur-md">
          Loading...
        </div>
      </main>
    );
  }

  if (!authToken && !isMapPreviewMode) {
    return (
      <main className="flex min-h-[100svh] items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.16),_transparent_46%),linear-gradient(180deg,_#020617_0%,_#020617_100%)] px-4 text-white">
        <div className="rounded-full border border-white/10 bg-[#111827]/80 px-4 py-2 text-sm text-slate-200 backdrop-blur-md">
          Redirecting to sign up...
        </div>
      </main>
    );
  }

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#0b1220]">
      <div className="relative h-full w-full">
        {/* FULL-SCREEN MAP BACKGROUND */}
        <div className="fixed inset-0 z-0 h-[100dvh] w-screen overflow-hidden">
          <ErrorBoundary
            sectionName="home-map"
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.16),_transparent_46%),linear-gradient(180deg,_#020617_0%,_#020617_100%)] px-4">
                <SectionErrorFallback
                  title="Map unavailable right now."
                  body="Try refreshing. You can still browse the rest of Neara."
                  className="w-full max-w-md bg-slate-950/82"
                />
              </div>
            }
            resetKey={`${searchOpen}:${String(focusStoreId || "")}:${String(selectedStore?.id || "")}`}
          >
            <HomeMap
              onStoreSelect={
                isMapPreviewMode ? handlePreviewStoreSelect : handleStoreCardSelect
              }
              focusStoreId={focusStoreId}
              suppressedStoreId={dismissedFocusStoreId}
              focusCoordinates={
                isMapPreviewMode
                  ? focusCoordinates
                  : (selectedStoreCoordinates ?? focusCoordinates)
              }
              previewMode={isMapPreviewMode}
              activeStoreId={
                isMapPreviewMode ? focusStoreId : (selectedStore?.id ?? null)
              }
            />
          </ErrorBoundary>
        </div>
        {/* map fade for readability */}
        <div
          className={`pointer-events-none fixed inset-0 z-10 ${
            isMapPreviewMode
              ? "bg-gradient-to-b from-black/12 via-transparent to-black/18"
              : "bg-gradient-to-b from-black/20 via-transparent to-black/28"
          }`}
        />
      </div>
      {!isMapPreviewMode && !authState.hydrated ? (
        <div
          className="pointer-events-none fixed inset-x-0 z-30 flex justify-center px-4"
          style={{ top: "max(env(safe-area-inset-top), 24px)" }}
        >
          <div className="rounded-full border border-white/10 bg-[#111827]/80 px-4 py-2 text-sm text-slate-200 backdrop-blur-md">
            Loading...
          </div>
        </div>
      ) : null}
      {isMapPreviewMode ? (
        <div
          className="fixed left-6 z-30"
          style={{ top: "max(env(safe-area-inset-top), 24px)" }}
        >
          <button
            onClick={handlePreviewBack}
            className="flex h-11 items-center gap-2 rounded-full bg-[#111827]/85 px-4 text-sm font-semibold text-white shadow-[0_10px_30px_rgba(0,0,0,0.35)] ring-1 ring-white/10 backdrop-blur-md transition active:scale-95"
          >
            <span aria-hidden="true">←</span>
            <span>Back</span>
          </button>
        </div>
      ) : (
        <div
          className="fixed left-6 z-30"
          style={{ top: "max(env(safe-area-inset-top), 24px)" }}
        >
          <div className="relative">
            <button
              type="button"
              onClick={openMenu}
              aria-label="Open navigation menu"
              className="relative flex h-12 w-12 items-center justify-center rounded-full bg-[#111827]/80 text-white shadow-[0_10px_30px_rgba(0,0,0,0.35)] ring-1 ring-white/10 backdrop-blur-md transition active:scale-95"
            >
              <svg
                className="h-6 w-6 text-white"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M4 6h16M4 12h16m-7 6h7"
                />
              </svg>

              {!isMenuOpen && totalUnreadCount > 0 ? (
                <span className="absolute right-1 top-1 h-3 w-3 rounded-full border-2 border-white bg-red-500" />
              ) : null}
            </button>

            {isMenuHintVisible ? (
              <OnboardingHint className="absolute left-[3.6rem] top-1/2 w-max max-w-[180px] -translate-y-1/2">
                Tap to open menu
              </OnboardingHint>
            ) : null}
          </div>
        </div>
      )}
      {!isMapPreviewMode ? (
        <SideNavigationDrawer
          isOpen={isMenuOpen}
          profileHref={profileHref}
          isAuthenticated={authState.isAuthenticated}
          isStoreOwner={authState.isStoreOwner}
          myStoreHref={ownerStore ? `/store/${ownerStore.id}` : null}
          userName={userName}
          isPro={authState.isPro}
          hasUnreadMessages={isMenuOpen && totalUnreadCount > 0}
          onClose={closeMenu}
          onSettings={handleOpenSettings}
        />
      ) : null}
      {/* SEARCH OVERLAY */}
      {searchOpen && (
        <div
          id="home-search-modal"
          className="fixed inset-0 z-40 h-[100dvh] overflow-hidden bg-black/45 backdrop-blur-[3px] overscroll-none"
        >
          <div className="absolute inset-x-0 top-0 h-[100dvh] overflow-hidden px-4 pb-8 pt-[max(56px,env(safe-area-inset-top)+16px)] sm:px-5">
            <div className="mx-auto w-[calc(100%-24px)] max-w-[760px] overflow-hidden rounded-[28px] bg-[#111827] shadow-[0_18px_48px_rgba(0,0,0,0.45)] ring-1 ring-white/10">
              <div className="flex items-start justify-between gap-4 px-6 pb-5 pt-6">
                <h2 className="text-[18px] font-semibold leading-tight text-white">
                  Search
                </h2>
                <button
                  onClick={() => setSearchOpen(false)}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-lg text-white transition active:scale-95"
                  aria-label="Close search"
                >
                  ×
                </button>
              </div>

              <div className="max-h-[72vh] space-y-5 overflow-y-auto overscroll-contain px-6 pb-6">
                <div className="rounded-[28px] bg-white/5 px-5 py-6 ring-1 ring-white/10 shadow-inner shadow-black/10">
                  <p className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-gray-400">
                    Nearby
                  </p>
                  <p className="text-[16px] font-semibold text-white">
                    Current location
                  </p>
                </div>

                <div className="flex h-16 items-center gap-3 rounded-[28px] bg-[#0f172a] px-5 shadow-[0_12px_26px_rgba(0,0,0,0.28)] ring-1 ring-white/10">
                  <button
                    onClick={handleSearchSubmit}
                    className="shrink-0"
                    aria-label="Search"
                  >
                    <svg
                      className="h-5 w-5 text-gray-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                      />
                    </svg>
                  </button>
                  <TextField
                    id="home-search-query"
                    label="Search stores or products"
                    hideLabel
                    value={searchValue}
                    onChange={(nextValue) => {
                      const normalizedNextValue = normalizeSearchQuery(nextValue);
                      setSearchValue(nextValue);
                      if (normalizedNextValue.length >= HOME_SEARCH_MIN_LEN) {
                        setModalLoading(
                          !modalSearchCacheRef.current.has(normalizedNextValue.toLowerCase()),
                        );
                      } else {
                        setModalLoading(false);
                      }
                      logDevInfo("search", "query changed", {
                        query: normalizedNextValue,
                        source: "home-preview",
                      });
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        handleSearchSubmit();
                      }
                    }}
                    autoFocus
                    placeholder="Search stores or products"
                    containerClassName="w-full space-y-0"
                    shellClassName="border-0 bg-transparent px-0 py-0 shadow-none focus-within:border-0 focus-within:bg-transparent focus-within:shadow-none"
                    inputClassName="w-full border-none bg-transparent text-[16px] font-medium text-white outline-none placeholder:text-gray-500"
                  />
                </div>

                {searchValue.trim().length > 0 && (
                  <ErrorBoundary
                    sectionName="home-search-results"
                    title="Results couldn’t be loaded."
                    body="Try refreshing. You can still search again."
                    resetKey={`${searchValue.trim()}:${modalResults.length}:${modalLoading}:${modalError}`}
                  >
                    <HomeSearchResultsSection
                      handleOpenStore={handleOpenStore}
                      handleShowResultOnMap={handleShowResultOnMap}
                      modalError={modalError}
                      modalLoading={modalLoading}
                      modalResults={modalResults}
                      warmStorePage={warmStorePage}
                    />
                  </ErrorBoundary>
                )}

                <div className="pt-3">
                  <SectionHeader
                    title="Recent stores"
                    action={
                      <button
                        className="text-xs font-semibold text-blue-300"
                        onClick={() => {
                          localStorage.removeItem("recentStores");
                          setRecentStores([]);
                        }}
                      >
                        Clear
                      </button>
                    }
                  />

                  <div className="space-y-3.5">
                    {recentStores.length === 0 ? (
                      <EmptyState
                        title="Recently viewed stores will appear here."
                        className="rounded-[20px] bg-slate-950/35 px-4 py-3.5 ring-1 ring-inset ring-white/[0.05]"
                      />
                    ) : (
                      recentStores.map((item, idx) => (
                        <button
                          key={item.id}
                          onMouseEnter={() => warmStorePage(item.id)}
                          onFocus={() => warmStorePage(item.id)}
                          onClick={() => handleOpenStore(item.id)}
                          className="fade-slide-card flex w-full items-center gap-4 rounded-2xl px-2 py-2.5 text-left transition active:scale-[0.99] active:bg-white/5"
                          style={{ animationDelay: `${idx * 90}ms` }}
                        >
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-base shadow-sm ring-1 ring-white/10">
                            🏬
                          </div>
                          <div className="flex-1 border-b border-white/10 pb-3.5">
                            <div className="text-[15px] font-semibold text-white">
                              {item.name}
                            </div>
                            <div className="text-[12px] text-gray-400">
                              {item.subtitle || "Store"}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {selectedStore && !searchOpen && isMapPreviewMode ? (
        <div
          className="fixed left-4 right-4 z-30 flex justify-center transition-all duration-300"
          style={{ bottom: `${sheetHeight + 16}px` }}
        >
          <div className="w-full max-w-sm overflow-hidden rounded-[26px] bg-[#111827]/94 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.38)] ring-1 ring-white/10 backdrop-blur-sm">
            <div className="flex items-start gap-3">
              {selectedStore.image_url ? (
                <img
                  src={selectedStore.image_url}
                  alt={selectedStore.store_name}
                  className="h-24 w-24 flex-shrink-0 rounded-2xl object-cover"
                />
              ) : (
                <div className="flex h-24 w-24 flex-shrink-0 items-center justify-center rounded-2xl bg-[#1f2937] text-3xl">
                  🏪
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-[16px] font-bold text-white">
                      {selectedStore.store_name}
                    </h3>
                    <p className="truncate text-[12px] text-slate-400">
                      {selectedStore.category}
                    </p>
                  </div>

                  {selectedStore.verified ? (
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
                      Verified
                    </span>
                  ) : null}
                </div>

                <p className="mt-2 line-clamp-2 text-[13px] text-slate-300">
                  {selectedStore.address || "Nearby store"}
                </p>

                <Link
                  href={`/store/${selectedStore.id}`}
                  className="mt-4 inline-flex rounded-2xl bg-white px-4 py-2.5 text-[13px] font-semibold leading-none text-black transition active:scale-[0.98]"
                >
                  Open Store
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : null}
      {selectedStore && !searchOpen && !isMapPreviewMode && (
        <div
          className="fixed left-4 right-4 z-30 flex justify-center transition-all duration-300"
          style={{ bottom: `${sheetHeight + 16}px` }}
        >
          <div className="w-full overflow-hidden rounded-[28px] bg-[#111827]/95 shadow-[0_20px_50px_rgba(0,0,0,0.4)] ring-1 ring-white/10 backdrop-blur-sm lg:max-w-[360px]">
            {selectedStore.image_url ? (
              <img
                src={selectedStore.image_url}
                alt={selectedStore.store_name}
                className="h-28 w-full object-cover lg:h-[220px]"
              />
            ) : (
              <div className="flex h-28 w-full items-center justify-center bg-[#1f2937] text-5xl lg:h-[220px]">
                🏪
              </div>
            )}

            <div className="p-5">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[18px] font-bold text-white">
                    {selectedStore.store_name}
                  </h3>
                  <p className="text-[13px] text-gray-400">
                    {selectedStore.category}
                  </p>
                </div>

                {selectedStore.verified && (
                  <span className="rounded-full bg-green-50 px-3 py-1 text-[11px] font-semibold text-green-700">
                    Verified
                  </span>
                )}
              </div>

              <p className="mb-5 text-[14px] text-gray-300">
                {selectedStore.address || "Nearby store"}
              </p>

              <div className="flex gap-3">
                <Link
                  href={`/store/${selectedStore.id}`}
                  className="flex-1 rounded-2xl bg-white px-4 py-3.5 text-center text-[14px] font-semibold leading-none text-black transition active:scale-[0.98]"
                >
                  Open Store
                </Link>

                <button
                  onClick={handleCloseSelectedStore}
                  className="rounded-2xl bg-white/10 px-4 py-3.5 text-[14px] font-semibold leading-none text-white transition active:scale-[0.98]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* BOTTOM SHEET */}
      <div
        className={`fixed bottom-0 left-0 right-0 z-20 overflow-hidden rounded-t-[34px] bg-[#0f172a]/96 px-5 pb-8 pt-3 shadow-[0_-18px_45px_rgba(0,0,0,0.45)] ring-1 ring-white/10 backdrop-blur-sm transition-[height] ease-out touch-none ${
          isDragging ? "duration-0" : "duration-500"
        }`}
        style={{ height: `${sheetHeight}px` }}
      >
        {/* Drag handle */}
        <div
          className="sticky top-0 z-10 mb-3 flex justify-center bg-[#0f172a] pt-2 cursor-grab select-none touch-none active:cursor-grabbing"
          onMouseDown={(event) => startDrag(event.clientY)}
          onTouchStart={(event) => startDrag(event.touches[0].clientY)}
        >
          <div className="h-1.5 w-12 rounded-full bg-white/20"></div>
        </div>

        {/* Search - always visible */}
        <div className="relative mb-5">
          <button
            onClick={() => {
              dismissSearchHint();
              setSearchOpen(true);
            }}
            className="flex w-full items-center gap-3 rounded-[24px] bg-[#111827] px-5 py-4 shadow-[0_10px_24px_rgba(0,0,0,0.22)] ring-1 ring-white/10 transition active:scale-[0.98]"
          >
            <svg
              className="h-6 w-6 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>

            <span className="text-[17px] font-semibold text-white/90">
              Search stores or products
            </span>
          </button>

          {isSearchHintVisible ? (
            <OnboardingHint className="absolute left-4 top-full mt-2 max-w-[220px]">
              Type 3+ letters to search
            </OnboardingHint>
          ) : null}
        </div>

        {contentVisible && (
          <>
            {/* Recent header */}
            <SectionHeader
              title="Recent stores"
              action={
                <button
                  className="text-sm font-semibold text-blue-400"
                  onClick={() => {
                    localStorage.removeItem("recentStores");
                    setRecentStores([]);
                  }}
                >
                  Clear
                </button>
              }
            />

            {/* Recent stores */}
            <div className="space-y-3.5">
              {recentStores.length === 0 ? (
                <EmptyState
                  title="Recently viewed stores will appear here."
                  className="rounded-[20px] bg-slate-950/35 px-4 py-3.5 ring-1 ring-inset ring-white/[0.05]"
                />
              ) : (
                recentStores.map((item) => (
                  <button
                    key={item.id}
                    onMouseEnter={() => warmStorePage(item.id)}
                    onFocus={() => warmStorePage(item.id)}
                    onClick={() => handleOpenStore(item.id)}
                    className="flex w-full items-center gap-4 rounded-2xl px-2 py-2.5 text-left transition active:scale-[0.99] active:bg-white/5"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-base shadow-sm ring-1 ring-white/10">
                      🏬
                    </div>
                    <div className="flex-1 border-b border-white/10 pb-3.5">
                      <div className="text-[15px] font-semibold text-white">
                        {item.name}
                      </div>
                      <div className="text-[12px] text-gray-400">
                        {item.subtitle || "Store"}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<div className="p-6 text-white">Loading…</div>}>
      <HomeContent />
    </Suspense>
  );
}
