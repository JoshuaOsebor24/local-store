"use client";

import Link from "next/link";
import nextDynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { getApiBase } from "../lib/apiBase";

const HomeMap = nextDynamic(() => import("../components/HomeMap"), {
  ssr: false,
});

type SearchResult = {
  id: number;
  storeId?: number | string | null;
  store_id?: number | string | null;
  storeid?: number | string | null;
  price: number | string;
  distance?: string | null;
  distance_km?: number | null;
  store_name?: string;
  store?: string | { id?: number | string };
  verified?: boolean;
  rating?: string | number | null;
  product_name?: string;
  product?: string;
  variant?: string | null;
  variant_name?: string | null;
  specification?: string | null;
  stock?: string | number | null;
  quantity?: number | null;
  stock_quantity?: number | null;
  in_stock?: boolean | null;
  stockColor?: string;
  image_url?: string | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
};

function SearchPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  // TEMP: force API base for debugging
  const apiBase = "http://localhost:5050";

  const initialQuery =
    searchParams.get("q") ||
    searchParams.get("query") ||
    searchParams.get("product") ||
    "Fanta";
  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery); // committed term after debounce/submit

  const urlLat = searchParams.get("lat");
  const urlLng = searchParams.get("lng");

  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastCompletedQuery, setLastCompletedQuery] = useState("");
  // Start with a sensible default so we always send coords for distance calc
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
  }>({ lat: 6.5244, lng: 3.3792 });
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<number | string | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [isScrolled, setIsScrolled] = useState(false);
  const fetchController = useRef<AbortController | null>(null);
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);
  const activeRequestId = useRef(0);
  const resultsRef = useRef<SearchResult[]>([]);

  const getRecentSearches = useCallback(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem("recentSearches");
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
    } catch {
      return [];
    }
  }, []);

  const saveRecentSearch = useCallback(
    (term: string) => {
      if (typeof window === "undefined") return;
      const trimmed = term.trim();
      if (!trimmed) return;
      const current = getRecentSearches().filter(
        (item) => item.toLowerCase() !== trimmed.toLowerCase(),
      );
      const updated = [trimmed, ...current].slice(0, 5);
      localStorage.setItem("recentSearches", JSON.stringify(updated));
      setRecentSearches(updated);
    },
    [getRecentSearches],
  );

  // commit search term with debounce
  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      setQuery(searchTerm);
    }, 400);
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [searchTerm]);

  useEffect(() => {
    setSearchTerm(initialQuery);
    setQuery(initialQuery);
  }, [initialQuery]);

  // Track viewport height after mount to avoid hydration mismatch
  useEffect(() => {
    setMounted(true);
    const handleViewport = () => {
      const vv = window.visualViewport;
      const h = vv?.height ?? window.innerHeight;
      setViewportHeight(h);
    };
    handleViewport();
    window.addEventListener("resize", handleViewport);
    window.visualViewport?.addEventListener("resize", handleViewport);
    window.visualViewport?.addEventListener("scroll", handleViewport);
    return () => {
      window.removeEventListener("resize", handleViewport);
      window.visualViewport?.removeEventListener("resize", handleViewport);
      window.visualViewport?.removeEventListener("scroll", handleViewport);
    };
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;

    const original = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyWidth: body.style.width,
      bodyTop: body.style.top,
      bodyHeight: body.style.height,
      bodyTouchAction: body.style.touchAction,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
    };

    // Prevent touchmove except inside #resultsScroll
    const preventScroll = (e: TouchEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest("#resultsScroll")) {
        e.preventDefault();
      }
    };

    const applyLock = () => {
      html.style.overflow = "hidden";
      body.style.overflow = "hidden";
      body.style.position = "fixed";
      body.style.width = "100%";
      body.style.left = "0";
      body.style.right = "0";
      body.style.top = "0";
      body.style.touchAction = "none";
      const vh = window.visualViewport?.height || window.innerHeight;
      body.style.height = `${vh}px`;
    };

    const handleViewport = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      setViewportHeight(vv.height);
      body.style.height = `${vv.height}px`;
      body.style.top = `-${vv.offsetTop}px`;
    };

    applyLock();
    handleViewport();
    document.addEventListener("touchmove", preventScroll, { passive: false });

    window.addEventListener("resize", handleViewport);
    window.visualViewport?.addEventListener("resize", handleViewport);
    window.visualViewport?.addEventListener("scroll", handleViewport);

    return () => {
      window.removeEventListener("resize", handleViewport);
      window.visualViewport?.removeEventListener("resize", handleViewport);
      window.visualViewport?.removeEventListener("scroll", handleViewport);
      document.removeEventListener("touchmove", preventScroll);

      html.style.overflow = original.htmlOverflow;
      body.style.overflow = original.bodyOverflow;
      body.style.position = original.bodyPosition;
      body.style.width = original.bodyWidth;
      body.style.top = original.bodyTop;
      body.style.height = original.bodyHeight;
      body.style.touchAction = original.bodyTouchAction;
      body.style.left = original.bodyLeft;
      body.style.right = original.bodyRight;
    };
  }, []);

  useEffect(() => {
    setRecentSearches(getRecentSearches());
  }, [getRecentSearches]);

  // keep a live ref of results for error decisions
  useEffect(() => {
    resultsRef.current = results;
  }, [results]);

  useEffect(() => {
    if (urlLat && urlLng) {
      const parsedLat = parseFloat(urlLat);
      const parsedLng = parseFloat(urlLng);

      if (!Number.isNaN(parsedLat) && !Number.isNaN(parsedLng)) {
        setUserLocation({ lat: parsedLat, lng: parsedLng });
        return;
      }
    }

    if (!navigator.geolocation) {
      return; // keep default
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        // keep default
      },
    );
  }, [urlLat, urlLng]);

  const MIN_QUERY_LEN = 3;

  useEffect(() => {
    const fetchResults = async () => {
      const trimmed = query.trim();
      if (!trimmed) {
        if (fetchController.current) {
          fetchController.current.abort();
          fetchController.current = null;
        }
        setResults([]);
        setLastCompletedQuery("");
        setLoading(false);
        return;
      }

      if (trimmed.length < MIN_QUERY_LEN) {
        if (fetchController.current) {
          fetchController.current.abort();
          fetchController.current = null;
        }
        setResults([]);
        setLastCompletedQuery("");
        setLoading(false);
        setError("");
        return;
      }

      const requestId = ++activeRequestId.current;
      try {
        setLoading(true);
        setError("");

        // cancel previous
        if (fetchController.current) {
          fetchController.current.abort();
        }
        const controller = new AbortController();
        fetchController.current = controller;

        const params = new URLSearchParams();
        params.set("query", query);
        params.set("lat", String(userLocation.lat));
        params.set("lng", String(userLocation.lng));

        const fallbackParams = new URLSearchParams();
        fallbackParams.set("product", query);
        fallbackParams.set("lat", String(userLocation.lat));
        fallbackParams.set("lng", String(userLocation.lng));

        const timeoutId = setTimeout(() => controller.abort("timeout"), 15000);
        let lastError: string | null = null;

        const firstUrl = `${apiBase}/search?${params.toString()}`;
        const fallbackUrl = `${apiBase}/search?${fallbackParams.toString()}`;
        console.log("FETCH URL:", firstUrl, { requestId, query });
        console.log("FETCH DEBUG", {
          apiBase,
          firstUrl,
          fallbackUrl,
          requestId,
          query,
        });

        try {
          let response = await fetch(firstUrl, {
            signal: controller.signal,
            cache: "no-store",
          });
          console.debug("Search fetch status", {
            url: firstUrl,
            status: response.status,
            ok: response.ok,
            requestId,
          });

          if (!response.ok) {
            response = await fetch(fallbackUrl, {
              signal: controller.signal,
              cache: "no-store",
            });
            console.debug("Search fallback status", {
              url: fallbackUrl,
              status: response.status,
              ok: response.ok,
              requestId,
            });
          }

          if (!response.ok) {
            const text = await response.text();
            lastError = `Search failed: ${response.status}`;
            console.debug("SEARCH non-OK", {
              status: response.status,
              firstUrl,
              fallbackUrl,
              body: text,
              requestId,
            });
            throw new Error(lastError);
          }

          const data = await response.json();
          console.log("RESPONSE:", data);

          if (!data || !Array.isArray(data.results)) {
            if (requestId === activeRequestId.current) {
              console.debug("Invalid response format", { requestId, data });
              setResults([]);
            }
            return;
          }

          const arr = data.results;
          console.log("RESULT COUNT:", arr.length, {
            requestId,
            sample: arr.slice(0, 2),
          });
          if (requestId === activeRequestId.current) {
            setResults(arr);
            console.debug("setResults", { requestId, count: arr.length });
            setLastCompletedQuery(query);
            saveRecentSearch(query);
            setError("");
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            console.debug("Search fetch aborted", {
              requestId,
              reason: err.name,
              message: err.message,
            });
            if (requestId === activeRequestId.current) {
              setLoading(false);
            }
            return;
          }
          const message =
            err instanceof Error ? err.message : lastError || String(err);
          lastError = message || lastError;
          if (requestId === activeRequestId.current) {
            console.log("SET ERROR SOURCE: search/page.tsx fetch-error", {
              requestId,
              error: lastError,
            });
            console.log("SEARCH CATCH", {
              requestId,
              error: err,
              name: err instanceof Error ? err.name : undefined,
              message: err instanceof Error ? err.message : String(err),
              firstUrl,
              fallbackUrl,
            });
            setError(`SEARCH ERROR: ${err instanceof Error ? err.message : String(err)}`);
            console.warn("setError: fetch failed", {
              requestId,
              error: lastError,
            });
          }
        } finally {
          clearTimeout(timeoutId);
          if (requestId === activeRequestId.current) {
            fetchController.current = null;
            setLoading(false);
            console.debug("setLoading(false)", { requestId });
          }
        }
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          // ignore aborts (typing / debounce)
          console.debug("setLoading(false) abort", {
            requestId: activeRequestId.current,
          });
          setLoading(false);
          return;
        }
        console.error(err);
        console.log("SET ERROR SOURCE: search/page.tsx outer-catch", {
          err: err instanceof Error ? err.message : err,
        });
        console.log("SEARCH CATCH outer", {
          requestId: activeRequestId.current,
          error: err,
          name: err instanceof Error ? err.name : undefined,
          message: err instanceof Error ? err.message : String(err),
        });
        setError(`SEARCH ERROR: ${err instanceof Error ? err.message : String(err)}`);
        console.warn("setError: outer catch", { err });
      } finally {
        fetchController.current = null;
      }
    };

    fetchResults();

    // keep URL in sync without causing extra fetches
    if (query.trim()) {
      router.replace(`/search?q=${encodeURIComponent(query.trim())}`);
    }
  }, [query, userLocation, saveRecentSearch, router, apiBase]);

  const normalizedResults = useMemo(() => {
    const computeFallbackDistance = (
      storeLat: string | number | null | undefined,
      storeLng: string | number | null | undefined,
    ) => {
      const latNum = Number(storeLat);
      const lngNum = Number(storeLng);

      if (Number.isNaN(latNum) || Number.isNaN(lngNum)) return "";

      const toRad = (deg: number) => (deg * Math.PI) / 180;
      const R = 6371;
      const dLat = toRad(latNum - userLocation.lat);
      const dLon = toRad(lngNum - userLocation.lng);

      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(userLocation.lat)) *
          Math.cos(toRad(latNum)) *
          Math.sin(dLon / 2) *
          Math.sin(dLon / 2);

      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return `${(R * c).toFixed(2)} km away`;
    };

    const mapped = results.map((item, index) => {
      const storeName =
        typeof item.store_name === "string"
          ? item.store_name
          : typeof item.store === "string"
            ? item.store
            : "Unknown Store";

      const productName =
        typeof item.product_name === "string"
          ? item.product_name
          : typeof item.product === "string"
            ? item.product
            : query;

      const variantText =
        item.variant || item.variant_name || item.specification || "";

      const productLine = variantText
        ? `${productName} • ${variantText}`
        : productName;

      const quantity =
        typeof item.quantity === "number"
          ? item.quantity
          : typeof item.stock_quantity === "number"
            ? item.stock_quantity
            : typeof item.stock === "number"
              ? item.stock
              : null;

      let stockText = "Stock unavailable";
      let stockColor = "bg-slate-400";

      if (typeof quantity === "number") {
        if (quantity <= 0) {
          stockText = "Out of stock";
          stockColor = "bg-red-500";
        } else if (quantity <= 3) {
          stockText = `Low stock: ${quantity}`;
          stockColor = "bg-amber-400";
        } else {
          stockText = `In stock: ${quantity}`;
          stockColor = "bg-green-500";
        }
      } else if (typeof item.stock === "string") {
        stockText = item.stock;
        stockColor = item.stockColor || "bg-green-500";
      }

      const storeId =
        item.store_id ??
        item.storeId ??
        (typeof item.store === "object" && item.store !== null
          ? item.store.id
          : undefined) ??
        item.storeid ??
        item.id ??
        index + 1;

      return {
        id: storeId,
        storeId,
        price: item.price ?? "—",
        store: storeName,
        verified: Boolean(item.verified),
        rating: item.rating || "",
        product: productLine,
        stock: stockText,
        stockColor,
        latitude: item.latitude,
        longitude: item.longitude,
        image:
          item.image_url ||
          "https://images.unsplash.com/photo-1624517452488-04869289c4ca?auto=format&fit=crop&w=400&q=80",
        distance:
          item.distance ||
          (typeof item.distance_km === "number"
            ? `${item.distance_km.toFixed(2)} km away`
            : computeFallbackDistance(item.latitude, item.longitude)),
      };
    });

    return mapped;
  }, [results, query, userLocation]);

  useEffect(() => {
    if (!activeId) return;
    const el = cardRefs.current[String(activeId)];
    if (el && el.scrollIntoView) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeId]);

  const tooShort =
    query.trim().length > 0 && query.trim().length < MIN_QUERY_LEN;
  const showEmptyState =
    !loading &&
    !error &&
    !tooShort &&
    lastCompletedQuery === query &&
    normalizedResults.length === 0;

  return (
    <main
      className="fixed inset-0 w-screen overflow-hidden bg-[#0b1220] font-sans"
      style={
        mounted && viewportHeight
          ? { height: `${viewportHeight}px` }
          : { height: "100vh" }
      }
    >
      {/* Real map */}
      {/* <div className="absolute inset-0 z-0">
        <HomeMap
          searchQuery={query}
          onlySearchResults
          userLocation={userLocation}
          focusStoreId={activeId}
          activeStoreId={activeId}
          onStoreSelect={(store) => {
            setActiveId(store.id);
            router.push(`/store/${store.id}`);
          }}
        />
      </div> */}

      <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-[#1a2450]/35 via-[#1a2450]/12 to-[#0f172a]/50 transition-opacity duration-300" />

      {/* Sticky Search Bar */}
      <div
        className="sticky top-0 z-30 px-4 pt-4"
        style={{
          transform: `translateY(${isScrolled ? "0px" : "0px"})`,
          transition: "transform 280ms ease, box-shadow 280ms ease",
        }}
      >
        <div
          className={`backdrop-blur-xl bg-white/10 border border-white/10 rounded-2xl flex items-center gap-3 px-3 py-3 transition-shadow ${
            isScrolled
              ? "shadow-[0_16px_36px_rgba(0,0,0,0.45)]"
              : "shadow-[0_10px_26px_rgba(0,0,0,0.25)]"
          }`}
        >
          <button
            onClick={() => router.push("/")}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white active:scale-95 transition"
          >
            ←
          </button>
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                setQuery(searchTerm);
              }
            }}
            className="flex-1 rounded-xl bg-white/5 px-3 py-2 text-white placeholder:text-slate-400 focus:outline-none"
            placeholder="Search products or stores"
          />
        </div>
      </div>

      <div className="relative z-20 mt-4 px-5 space-y-3">
        {recentSearches.length > 0 && (
          <div className="rounded-2xl border border-white/10 bg-[#111827]/90 px-4 py-3.5 shadow-lg">
            <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
              <span>Recent searches</span>
              <button
                onClick={() => {
                  localStorage.removeItem("recentSearches");
                  setRecentSearches([]);
                }}
                className="text-[11px] font-semibold text-blue-300"
              >
                Clear
              </button>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {recentSearches.map((item) => (
                <button
                  key={item}
                  onClick={() => {
                    setSearchTerm(item);
                    setQuery(item);
                  }}
                  className="rounded-full bg-white/10 px-3.5 py-1.5 text-[13px] font-semibold text-white transition active:scale-95"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Results */}
      <div
        id="resultsScroll"
        className="relative z-20 mt-3 overflow-y-auto px-5 pb-12 pt-5 pr-3 bg-[#0b1220]/95 scroll-smooth border border-white/10 rounded-t-3xl shadow-[0_-16px_40px_rgba(0,0,0,0.55)] backdrop-blur-md space-y-3"
        style={{
          height: viewportHeight
            ? `calc(${viewportHeight}px - 170px)`
            : "calc(100vh - 170px)",
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 32px)",
          overscrollBehavior: "contain",
          WebkitOverflowScrolling: "touch",
        }}
        onScroll={(e) => setIsScrolled(e.currentTarget.scrollTop > 6)}
      >
        {loading && results.length === 0 ? (
          <div className="space-y-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="rounded-[24px] border border-white/10 bg-[#0f172a]/92 p-4 shadow-[0_14px_36px_rgba(0,0,0,0.35)] shimmer"
              >
                <div className="flex gap-4">
                  <div className="h-20 w-20 rounded-2xl bg-slate-700/70" />
                  <div className="flex-1 space-y-3">
                    <div className="h-4 w-24 rounded bg-slate-700/70" />
                    <div className="h-4 w-40 rounded bg-slate-700/70" />
                    <div className="h-3 w-32 rounded bg-slate-700/70" />
                    <div className="h-9 w-full rounded-xl bg-slate-700/70" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : error && normalizedResults.length === 0 ? (
          <div className="rounded-2xl border border-red-400/20 bg-[#111827]/95 p-4 text-center text-red-300 shadow-xl">
            {error}
          </div>
        ) : tooShort ? (
          <div className="rounded-2xl border border-white/10 bg-[#111827]/95 p-5 text-center text-slate-300 shadow-xl">
            Keep typing to search…
          </div>
        ) : showEmptyState ? (
          <div className="rounded-2xl border border-white/10 bg-[#111827]/95 p-5 text-center text-slate-300 shadow-xl">
            No results found for &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="space-y-3">
            {normalizedResults.map((item, index) => (
              <div
                key={`${item.store}-${item.product}-${item.storeId}-${index}`}
                className={`fade-slide-card rounded-[24px] border border-white/10 p-4 shadow-[0_14px_36px_rgba(0,0,0,0.35)] backdrop-blur-sm transition transform active:scale-[0.98] ${
                  String(activeId) === String(item.storeId)
                    ? "border-blue-400/70 shadow-[0_18px_38px_rgba(37,99,235,0.35)]"
                    : "border-white/10"
                } ${index === 0 ? "bg-[#111827]/95" : "bg-[#0f172a]/92"}`}
                style={{ animationDelay: `${index * 90}ms` }}
                onClick={() => {
                  setActiveId(item.storeId);
                }}
                ref={(el) => {
                  cardRefs.current[String(item.storeId)] = el;
                }}
              >
                <div className="flex gap-4">
                  <div className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-2xl bg-slate-800">
                    <img
                      src={item.image}
                      alt={item.product}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="rounded-full bg-blue-500/15 px-3 py-1 text-sm font-bold text-blue-300">
                        ₦{item.price}
                      </span>

                      {item.distance ? (
                        <span className="text-xs font-medium text-slate-400">
                          {item.distance}
                        </span>
                      ) : null}
                    </div>

                    <div className="mb-1 flex items-center gap-2">
                      <span className="truncate text-[15px] font-semibold text-white">
                        {item.store}
                      </span>

                      {item.verified && (
                        <span className="text-sm text-blue-400">✔</span>
                      )}

                      {item.rating ? (
                        <span className="ml-auto whitespace-nowrap text-xs font-semibold text-slate-300">
                          ⭐ {item.rating}
                        </span>
                      ) : null}
                    </div>

                    <p className="mb-2 line-clamp-2 text-sm text-slate-400">
                      {item.product}
                    </p>

                    <div className="mb-3 flex items-center gap-2">
                      <div
                        className={`h-2 w-2 rounded-full ${item.stockColor}`}
                      />
                      <span className="text-xs font-medium text-slate-400">
                        {item.stock}
                      </span>
                    </div>

                    <Link
                      href={`/store/${item.storeId}`}
                      onClick={(e) => {
                        e.stopPropagation();
                      }}
                      className="block w-full rounded-xl bg-[#2563EB] py-2.5 text-center text-sm font-semibold text-white transition hover:bg-[#1D4ED8]"
                    >
                      View Store
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Sheet removed for direct navigation */}
      <style jsx global>{`
        html,
        body {
          height: 100%;
          background: #0b1220;
          overscroll-behavior: none;
          overflow: hidden;
        }
        .card-pressable:active {
          transform: scale(0.985);
        }
      `}</style>
    </main>
  );
}

export const dynamic = "force-dynamic";

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="p-6 text-white">Loading…</div>}>
      <SearchPageContent />
    </Suspense>
  );
}
