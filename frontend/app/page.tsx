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

const HomeMap = nextDynamic(() => import("./components/HomeMap"), {
  ssr: false,
});

export const dynamic = "force-dynamic";

type SheetLevel = "collapsed" | "mid" | "full";

type RecentStore = { id: string; name: string; subtitle?: string };
type SearchResult = {
  id?: number | string;
  store_id?: number | string;
  storeId?: number | string;
  storeid?: number | string;
  store?: { id?: number | string } | string;
  store_name?: string;
  product_name?: string;
  product?: string;
  variant_name?: string;
  price?: number | string;
  distance?: string;
  distance_km?: number;
};

function HomeContent() {
  const [showSplash, setShowSplash] = useState(true);
  const [fadeSplash, setFadeSplash] = useState(false);
  const [viewportHeight, setViewportHeight] = useState(800);
  const [sheetHeight, setSheetHeight] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [modalResults, setModalResults] = useState<
    {
      storeId: string | number;
      store: string;
      product?: string;
      price?: string | number;
      distance?: string;
    }[]
  >([]);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState("");
  const modalRequestId = useRef(0);
  const [selectedStore, setSelectedStore] = useState<Store | null>(null);
  const [recentStores, setRecentStores] = useState<RecentStore[]>([]);
  const router = useRouter();
  const searchParams = useSearchParams();
  const focusStoreId = searchParams.get("focusStore");
  const sheetParam = searchParams.get("sheet");

  const handleSearchSubmit = () => {
    const trimmed = searchValue.trim();
    if (!trimmed) return;

    setSearchOpen(false);
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  // Inline search inside the home overlay (map modal)
  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++modalRequestId.current;
    const trimmed = searchValue.trim();
    const MIN_LEN = 3;

    if (!trimmed) {
      setModalResults([]);
      setModalLoading(false);
      setModalError("");
      return () => controller.abort();
    }

    if (trimmed.length < MIN_LEN) {
      setModalLoading(false);
      setModalError("");
      setModalResults([]);
      return () => controller.abort();
    }

    const timer = setTimeout(async () => {
      try {
        setModalLoading(true);
        setModalError("");

        const bases: string[] = [];
        if (process.env.NEXT_PUBLIC_API_URL) {
          bases.push(process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, ""));
        }
        if (typeof window !== "undefined") {
          const { protocol, hostname } = window.location;
          bases.push(`${protocol}//${hostname}:5050`);
          bases.push(`${protocol}//${hostname}`);
        }
        bases.push("http://localhost:5050");

        const params = new URLSearchParams();
        params.set("query", trimmed);

        let fetched = false;
        let lastError: string | null = null;

        for (const base of bases) {
          const url = `${base}/search?${params.toString()}`;
          console.debug("HOME MODAL SEARCH", {
            file: "app/page.tsx",
            query: trimmed,
            url,
            requestId,
          });
          try {
            const response = await fetch(url, {
              signal: controller.signal,
              cache: "no-store",
            });
            console.debug("HOME MODAL SEARCH status", {
              status: response.status,
              requestId,
            });
            if (!response.ok) {
              lastError = `Search failed (${response.status})`;
              continue;
            }
            const data = await response.json();
            if (!data || !Array.isArray(data.results)) {
              console.debug("HOME MODAL invalid response", { requestId, data });
              continue;
            }
            console.debug(
              "HOME MODAL SEARCH raw length",
              data.results.length,
              "sample",
              data.results.slice(0, 3),
              "requestId",
              requestId,
            );
            const normalized = data.results.map((item: SearchResult, index: number) => {
              const storeId =
                item.store_id ??
                item.storeId ??
                (typeof item.store === "object" && item.store !== null
                  ? item.store.id
                  : undefined) ??
                item.storeid ??
                item.id ??
                index;
              return {
                storeId,
                store: item.store_name || item.store || "Store",
                product:
                  item.product_name || item.product || item.variant_name || "",
                price: item.price,
                distance:
                  item.distance ||
                  (typeof item.distance_km === "number"
                    ? `${item.distance_km.toFixed(2)} km away`
                    : ""),
              };
            });
            console.debug(
              "HOME MODAL SEARCH normalized length",
              normalized.length,
              "requestId",
              requestId,
            );
            if (modalRequestId.current === requestId) {
              setModalResults(normalized);
              fetched = true;
              setModalLoading(false);
            }
            return;
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") {
              console.debug("HOME MODAL SEARCH abort", {
                requestId,
                query: trimmed,
              });
              return;
            }
            const message =
              err instanceof Error ? err.message : lastError || String(err);
            lastError = message || lastError;
            console.debug("HOME MODAL SEARCH error", { lastError, requestId });
          }
        }
        if (!fetched && modalRequestId.current === requestId) {
          setModalError(lastError || "Could not load results");
        }
      } finally {
        if (modalRequestId.current === requestId) {
          setModalLoading(false);
        }
      }
    }, 300); // debounce

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchValue]);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;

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
      e.preventDefault();
    };

    if (searchOpen) {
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
  }, [searchOpen]);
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

  // One-time splash per session
  useEffect(() => {
    if (typeof window === "undefined") return;
    const seen = sessionStorage.getItem("neara_splash_seen") === "1";
    if (seen) {
      setShowSplash(false);
      return;
    }
    const fadeTimer = setTimeout(() => setFadeSplash(true), 1200);
    const hideTimer = setTimeout(() => {
      setShowSplash(false);
      sessionStorage.setItem("neara_splash_seen", "1");
    }, 1600);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  // Intro splash fully disabled; keep hook to preserve ref usage.
  // No intro splash to initialize.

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

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#0b1220]">
      {showSplash && (
        <div
          className={`pointer-events-none absolute inset-0 z-50 overflow-hidden transition-opacity duration-500 ${
            fadeSplash ? "opacity-0" : "opacity-100"
          }`}
        >
          <img
            src="/image.png"
            alt="Neara splash"
            className="h-full w-full object-cover"
          />
        </div>
      )}
      <div className="relative h-full w-full">
        {/* FULL-SCREEN MAP BACKGROUND */}
        <div className="fixed inset-0 z-0 h-[100dvh] w-screen overflow-hidden">
          {" "}
          <HomeMap
            onStoreSelect={setSelectedStore}
            focusStoreId={focusStoreId}
          />
        </div>
        {/* map fade for readability */}
        <div className="pointer-events-none fixed inset-0 z-10 bg-gradient-to-b from-[#1a2450]/45 via-[#1a2450]/15 to-black/35" />
      </div>
      {/* MENU BUTTON */}
      <div
        className="fixed left-6 z-30"
        style={{ top: "max(env(safe-area-inset-top), 24px)" }}
      >
        <button className="relative flex h-12 w-12 items-center justify-center rounded-full bg-[#111827]/80 text-white shadow-[0_10px_30px_rgba(0,0,0,0.35)] ring-1 ring-white/10 backdrop-blur-md transition active:scale-95">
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

          <span className="absolute right-1 top-1 h-3 w-3 rounded-full border-2 border-white bg-red-500"></span>
        </button>
      </div>
      {/* SEARCH OVERLAY */}
      {searchOpen && (
        <div
          id="home-search-modal"
          className="fixed inset-0 z-40 h-[100dvh] overflow-hidden bg-black/45 backdrop-blur-[3px] overscroll-none"
        >
          <div className="absolute inset-x-0 top-0 h-[100dvh] overflow-hidden px-4 pb-8 pt-[max(56px,env(safe-area-inset-top)+16px)] sm:px-5">
            <div className="mx-auto w-[calc(100%-24px)] max-w-[760px] overflow-hidden rounded-[28px] bg-[#111827] shadow-[0_18px_48px_rgba(0,0,0,0.45)] ring-1 ring-white/10">
              <div className="flex items-start justify-between gap-4 px-6 pb-4 pt-6">
                <h2 className="text-[18px] font-semibold leading-tight text-white">
                  Find what you need
                </h2>
                <button
                  onClick={() => setSearchOpen(false)}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-lg text-white transition active:scale-95"
                  aria-label="Close search"
                >
                  ×
                </button>
              </div>

              <div className="max-h-[72vh] space-y-4 overflow-y-auto overscroll-contain px-6 pb-6">
                <div className="rounded-[28px] bg-white/5 px-5 py-6 ring-1 ring-white/10 shadow-inner shadow-black/10">
                  <p className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-gray-400">
                    Searching near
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
                  <input
                    value={searchValue}
                    onChange={(event) => setSearchValue(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        handleSearchSubmit();
                      }
                    }}
                    autoFocus
                    placeholder="Search product or store"
                    className="w-full border-none bg-transparent text-[16px] font-medium text-white outline-none placeholder:text-gray-500"
                  />
                </div>

                {searchValue.trim().length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                      <span>Results</span>
                      {modalLoading ? (
                        <span className="text-blue-200">Loading…</span>
                      ) : null}
                    </div>
                    {modalLoading ? (
                      <div className="space-y-2">
                        {[1, 2, 3].map((i) => (
                          <div
                            key={i}
                            className="shimmer h-14 rounded-xl bg-white/5"
                          />
                        ))}
                      </div>
                    ) : modalError ? (
                      <div className="rounded-xl border border-white/10 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">
                        {modalError}
                      </div>
                    ) : modalResults.length === 0 ? (
                      <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-200">
                        No results found for “{searchValue.trim()}”.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {modalResults.map((item, idx) => (
                          <button
                            key={`${item.storeId}-${item.product}`}
                            className="fade-slide-card flex w-full items-center justify-between rounded-xl bg-white/5 px-3 py-3 text-left text-sm text-white ring-1 ring-white/10 transition active:scale-[0.99]"
                            style={{ animationDelay: `${idx * 90}ms` }}
                            onClick={() => {
                              setSearchOpen(false);
                              router.push(`/store/${item.storeId}`);
                            }}
                          >
                            <div className="min-w-0">
                              <div className="truncate text-[15px] font-semibold text-white">
                                {item.store}
                              </div>
                              {item.product ? (
                                <div className="truncate text-[12px] text-slate-300">
                                  {item.product}
                                </div>
                              ) : null}
                            </div>
                            <div className="flex flex-col items-end text-xs text-slate-300">
                              {item.distance ? (
                                <span>{item.distance}</span>
                              ) : null}
                              {item.price ? (
                                <span className="font-semibold text-blue-200">
                                  ₦{Number(item.price).toLocaleString()}
                                </span>
                              ) : null}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-2">
                  <div className="mb-3 flex items-center justify-between px-1">
                    <h3 className="text-[16px] font-bold text-white">
                      Recent stores
                    </h3>
                    <button
                      className="text-xs font-semibold text-blue-300"
                      onClick={() => {
                        localStorage.removeItem("recentStores");
                        setRecentStores([]);
                      }}
                    >
                      Clear
                    </button>
                  </div>

                  <div className="space-y-3">
                    {recentStores.length === 0 ? (
                      <div className="rounded-2xl border border-white/5 bg-white/5 px-4 py-3 text-sm text-slate-300">
                        Your viewed stores will appear here.
                      </div>
                    ) : (
                      recentStores.map((item, idx) => (
                        <button
                          key={item.id}
                          onClick={() => router.push(`/store/${item.id}`)}
                          className="fade-slide-card flex w-full items-center gap-4 rounded-2xl px-2 py-2 text-left transition active:scale-[0.99] active:bg-white/5"
                          style={{ animationDelay: `${idx * 90}ms` }}
                        >
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-base shadow-sm ring-1 ring-white/10">
                            🏬
                          </div>
                          <div className="flex-1 border-b border-white/10 pb-3">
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
      {selectedStore && !searchOpen && (
        <div
          className="fixed left-4 right-4 z-30 transition-all duration-300"
          style={{ bottom: `${sheetHeight + 16}px` }}
        >
          <div className="overflow-hidden rounded-[28px] bg-[#111827]/95 shadow-[0_20px_50px_rgba(0,0,0,0.4)] ring-1 ring-white/10 backdrop-blur-sm">
            {selectedStore.image_url ? (
              <img
                src={selectedStore.image_url}
                alt={selectedStore.store_name}
                className="h-40 w-full object-cover"
              />
            ) : (
              <div className="flex h-40 w-full items-center justify-center bg-[#1f2937] text-5xl">
                🏪
              </div>
            )}

            <div className="p-4">
              <div className="mb-2 flex items-start justify-between gap-3">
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

              <p className="mb-4 text-[14px] text-gray-300">
                {selectedStore.address || "Nearby store"}
              </p>

              <div className="flex gap-3">
                <Link
                  href={`/store/${selectedStore.id}`}
                  className="flex-1 rounded-2xl bg-white px-4 py-3 text-center text-[14px] font-semibold text-black transition active:scale-[0.98]"
                >
                  Open Store
                </Link>

                <button
                  onClick={() => setSelectedStore(null)}
                  className="rounded-2xl bg-white/10 px-4 py-3 text-[14px] font-semibold text-white transition active:scale-[0.98]"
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
        className={`fixed bottom-0 left-0 right-0 z-20 overflow-hidden rounded-t-[34px] bg-[#0f172a]/96 pt-3 pb-8 px-5 shadow-[0_-18px_45px_rgba(0,0,0,0.45)] ring-1 ring-white/10 backdrop-blur-sm transition-[height] ease-out touch-none ${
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
        <button
          onClick={() => setSearchOpen(true)}
          className="mb-6 flex w-full items-center gap-3 rounded-[24px] bg-[#111827] px-5 py-4 shadow-[0_10px_24px_rgba(0,0,0,0.22)] ring-1 ring-white/10 transition active:scale-[0.98]"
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
            What are you looking for?
          </span>
        </button>

        {contentVisible && (
          <>
            {/* Categories */}
            <div className="flex gap-3 overflow-x-auto pb-5 touch-pan-x">
              <Category kind="drinks" label="Drinks" color="blue" />
              <Category kind="groceries" label="Groceries" color="green" />
              <Category kind="snacks" label="Snacks" color="orange" />
              <Category kind="dairy" label="Dairy" color="yellow" />
              <Category kind="electronics" label="Electronics" color="purple" />
            </div>

            {/* Recent header */}
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[17px] font-bold text-white">
                Recent stores
              </h3>
              <button
                className="text-sm font-semibold text-blue-400"
                onClick={() => {
                  localStorage.removeItem("recentStores");
                  setRecentStores([]);
                }}
              >
                Clear all
              </button>
            </div>

            {/* Recent stores */}
            <div className="space-y-3">
              {recentStores.length === 0 ? (
                <div className="rounded-2xl border border-white/5 bg-white/5 px-4 py-3 text-sm text-slate-300">
                  Your viewed stores will appear here.
                </div>
              ) : (
                recentStores.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => router.push(`/store/${item.id}`)}
                    className="flex w-full items-center gap-4 rounded-2xl px-2 py-2 text-left transition active:scale-[0.99] active:bg-white/5"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-base shadow-sm ring-1 ring-white/10">
                      🏬
                    </div>
                    <div className="flex-1 border-b border-white/10 pb-3">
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

type CategoryProps = { kind: string; label: string; color: string };

function Category({ kind, label, color }: CategoryProps) {
  const colorMap: Record<string, string> = {
    blue: "bg-blue-500/12",
    green: "bg-green-500/12",
    orange: "bg-orange-500/12",
    yellow: "bg-yellow-500/12",
    purple: "bg-purple-500/12",
  };

  const renderIcon = () => {
    switch (kind) {
      case "drinks":
        return (
          <svg
            viewBox="0 0 24 24"
            className="h-7 w-7 text-blue-300"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="M8 3h8l-1 6v9a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2V9L8 3Z" />
            <path d="M10 3v3m4-3v3" />
          </svg>
        );

      case "groceries":
        return (
          <svg
            viewBox="0 0 24 24"
            className="h-7 w-7 text-green-300"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="M6 7h12l-1.5 9H7.5L6 7Z" />
            <path d="M9 7a3 3 0 1 1 6 0" />
            <circle cx="9" cy="19" r="1.2" fill="currentColor" stroke="none" />
            <circle cx="15" cy="19" r="1.2" fill="currentColor" stroke="none" />
          </svg>
        );

      case "snacks":
        return (
          <svg
            viewBox="0 0 24 24"
            className="h-7 w-7 text-orange-300"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="M8 4h8l2 14H6L8 4Z" />
            <path d="M9 8h6M9.5 11h5M10 14h4" />
          </svg>
        );

      case "dairy":
        return (
          <svg
            viewBox="0 0 24 24"
            className="h-7 w-7 text-yellow-300"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="M9 3h6v3l2 3v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9l2-3V3Z" />
            <path d="M9 6h6" />
          </svg>
        );

      case "electronics":
        return (
          <svg
            viewBox="0 0 24 24"
            className="h-7 w-7 text-purple-300"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="M9 7v5a3 3 0 1 0 6 0V7" />
            <path d="M10 4v3M14 4v3" />
            <path d="M8 14h8M10 17h4" />
          </svg>
        );

      default:
        return <div className="h-7 w-7 rounded-full bg-white/20" />;
    }
  };

  return (
    <button className="flex min-w-[78px] flex-col items-center gap-2 rounded-2xl transition active:scale-95">
      <div
        className={`flex h-14 w-14 items-center justify-center rounded-2xl shadow-[0_8px_18px_rgba(0,0,0,0.18)] ring-1 ring-white/10 ${colorMap[color] || "bg-white/5"}`}
      >
        {renderIcon()}
      </div>
      <span className="text-[11px] font-semibold tracking-tight text-gray-300">
        {label}
      </span>
    </button>
  );
}
