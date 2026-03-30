"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import EmptyState from "../components/EmptyState";
import ErrorBoundary from "../components/ErrorBoundary";
import InlineNotice from "../components/InlineNotice";
import TextField from "../components/TextField";
import { apiRequest, getApiBase } from "../lib/apiBase";
import { navigateBackOrFallback } from "../lib/backNavigation";
import {
  logDevFailure,
  logDevInfo,
  logDevStart,
  logDevSuccess,
} from "../lib/devLogger";
import { prefetchStorePageData } from "../lib/stores";
import {
  buildGoogleMapsDirectionsUrl,
  buildStorePreviewHref,
} from "../lib/storeMapLinks";

type SearchResult = {
  id: number;
  storeId?: number | string | null;
  store_id?: number | string | null;
  storeid?: number | string | null;
  price?: number | string | null;
  distance?: string | null;
  distance_km?: number | null;
  store_name?: string;
  store?: string | { id?: number | string };
  verified?: boolean;
  rating?: string | number | null;
  category?: string | null;
  product_name?: string;
  product?: string;
  description?: string | null;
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
  match_source?: "store" | "product" | "variant" | null;
};

function normalizeSearchQuery(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

const MIN_QUERY_LEN = 2;
const SEARCH_DEBOUNCE_MS = 350;
const SEARCH_RESULTS_LIMIT = 24;

function resolveStoreId(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }

  return null;
}

function SearchResultsSection({
  activeId,
  cardRefs,
  error,
  handleOpenStore,
  handleShowOnMap,
  loading,
  normalizedResults,
  setActiveId,
  showEmptyState,
  tooShort,
  warmStorePage,
}: {
  activeId: number | string | null;
  cardRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  error: string;
  handleOpenStore: (storeId: string | number) => void;
  handleShowOnMap: (result: {
    storeId: number | string;
    latitude?: string | number | null;
    longitude?: string | number | null;
  }) => void;
  loading: boolean;
  normalizedResults: Array<{
    distance?: string;
    image: string;
    latitude?: string | number | null;
    longitude?: string | number | null;
    price?: string | number | null;
    priceLabel: string;
    product: string;
    rating?: string | number | null;
    stock: string;
    stockColor: string;
    store: string;
    storeId: string | number;
    verified?: boolean;
  }>;
  setActiveId: (value: number | string | null) => void;
  showEmptyState: boolean;
  tooShort: boolean;
  warmStorePage: (storeId: string | number) => void;
}) {
  if (loading && normalizedResults.length === 0) {
    return (
      <EmptyState
        title="Loading..."
        className="rounded-2xl border border-white/10 bg-[#111827]/95 p-5 shadow-xl"
      />
    );
  }

  if (error && normalizedResults.length === 0) {
    return (
      <InlineNotice className="rounded-2xl bg-[#111827]/95 p-4 text-center shadow-xl">
        Couldn’t load results
      </InlineNotice>
    );
  }

  if (tooShort) {
    return (
      <EmptyState
        title="Keep typing to search..."
        className="rounded-2xl border border-white/10 bg-[#111827]/95 p-5 shadow-xl"
      />
    );
  }

  if (showEmptyState) {
    return (
      <EmptyState
        title="No results found"
        className="rounded-2xl border border-white/10 bg-[#111827]/95 p-5 shadow-xl"
      />
    );
  }

  return (
    <div className="space-y-3">
      {normalizedResults.map((item, index) => (
        <div
          key={`${item.store}-${item.product}-${item.storeId}-${index}`}
          className={`fade-slide-card rounded-[24px] border border-white/10 p-5 shadow-[0_14px_36px_rgba(0,0,0,0.35)] backdrop-blur-sm transition transform active:scale-[0.98] ${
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
                alt={item.product || item.store}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="rounded-full bg-blue-500/15 px-3 py-1 text-sm font-bold text-blue-300">
                  {item.priceLabel}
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
                <div className={`h-2 w-2 rounded-full ${item.stockColor}`} />
                <span className="text-xs font-medium text-slate-400">
                  {item.stock}
                </span>
              </div>

              <div className="space-y-2.5">
                <Link
                  href={`/store/${item.storeId}`}
                  onMouseEnter={() => warmStorePage(item.storeId)}
                  onFocus={() => warmStorePage(item.storeId)}
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    handleOpenStore(item.storeId);
                  }}
                  className="block w-full rounded-xl bg-[#2563EB] px-4 py-3 text-center text-sm font-semibold leading-none text-white transition hover:bg-[#1D4ED8]"
                >
                  View Store
                </Link>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      handleShowOnMap(item);
                    }}
                    className="rounded-xl bg-white/10 px-3 py-2.5 text-sm font-semibold leading-none text-white transition hover:bg-white/15 active:scale-[0.98]"
                  >
                    Show on map
                  </button>
                  {buildGoogleMapsDirectionsUrl(item) ? (
                    <a
                      href={buildGoogleMapsDirectionsUrl(item) || "#"}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(event) => {
                        event.stopPropagation();
                      }}
                      className="rounded-xl bg-blue-500/20 px-3 py-2.5 text-center text-sm font-semibold leading-none text-blue-100 transition hover:bg-blue-500/25 active:scale-[0.98]"
                    >
                      Get directions
                    </a>
                  ) : (
                    <span className="rounded-xl bg-slate-800/70 px-3 py-2.5 text-center text-sm font-semibold leading-none text-slate-400">
                      Pin needed
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function SearchPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialQuery = normalizeSearchQuery(
    searchParams.get("query") ||
      searchParams.get("q") ||
      searchParams.get("product") ||
      "",
  );
  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery); // committed term after debounce/submit

  const urlLat = searchParams.get("lat");
  const urlLng = searchParams.get("lng");

  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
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
  const searchCacheRef = useRef(new Map<string, SearchResult[]>());

  const buildSearchCacheKey = useCallback(
    (term: string, location: { lat: number; lng: number }) =>
      `${term.toLowerCase()}::${location.lat.toFixed(3)}::${location.lng.toFixed(3)}`,
    [],
  );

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
      const trimmed = normalizeSearchQuery(term);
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

  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      const nextQuery = normalizeSearchQuery(searchTerm);
      setQuery((currentQuery) => (currentQuery === nextQuery ? currentQuery : nextQuery));
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [searchTerm]);

  useEffect(() => {
    setSearchTerm(initialQuery);
    setQuery(normalizeSearchQuery(initialQuery));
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

  useEffect(() => {
    const fetchResults = async () => {
      const trimmed = normalizeSearchQuery(query);

      if (!trimmed) {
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

      const cacheKey = buildSearchCacheKey(trimmed, userLocation);
      const cachedResults = searchCacheRef.current.get(cacheKey);

      if (cachedResults) {
        setResults(cachedResults);
        setLastCompletedQuery(trimmed);
        setLoading(false);
        setError("");
        logDevInfo("search", "cache hit", {
          query: trimmed,
          cacheKey,
          result_count: cachedResults.length,
        });
        return;
      }

      const requestId = ++activeRequestId.current;
      const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();

      try {
        setError("");
        setResults([]);
        setLastCompletedQuery("");

        if (fetchController.current) {
          fetchController.current.abort();
        }
        const controller = new AbortController();
        fetchController.current = controller;
        setLoading(true);

        const params = new URLSearchParams();
        params.set("query", trimmed);
        params.set("lat", String(userLocation.lat));
        params.set("lng", String(userLocation.lng));
        params.set("limit", String(SEARCH_RESULTS_LIMIT));
        const requestPath = `/search?${params.toString()}`;

        logDevStart("search", "request", {
          query: trimmed,
          requestId,
          requestPath,
          requestUrl: `${getApiBase()}${requestPath}`,
          source: "search-page",
        });

        let lastError: string | null = null;

        try {
          const result = await apiRequest<{
            message?: string;
            results?: SearchResult[];
          }>(requestPath, {
            requestKind: "search",
            signal: controller.signal,
          });
          const responseDurationMs =
            (typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt;
          const data = result.success ? result.data : undefined;
          const resultCount = Array.isArray(data?.results) ? data.results.length : 0;

          logDevSuccess("search", "response", {
            query: trimmed,
            requestId,
            requestUrl: result.url,
            status: result.status,
            duration_ms: Number(responseDurationMs.toFixed(1)),
            result_count: resultCount,
          });

          if (!result.success) {
            throw new Error(result.error);
          }

          if (!data || !Array.isArray(data.results)) {
            if (requestId === activeRequestId.current) {
              setResults([]);
              setLastCompletedQuery(trimmed);
              setError("");
            }
            return;
          }

          const arr = data.results;
          if (requestId === activeRequestId.current) {
            searchCacheRef.current.set(cacheKey, arr);
            setResults(arr);
            setLastCompletedQuery(trimmed);
            saveRecentSearch(trimmed);
            setError("");
            logDevSuccess("search", "results", {
              query: trimmed,
              requestId,
              result_count: arr.length,
              requestUrl: result.url,
              status: result.status,
            });
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            if (requestId === activeRequestId.current) {
              setLoading(false);
            }
            return;
          }
          const message =
            err instanceof Error ? err.message : lastError || String(err);
          lastError = message || lastError;
          if (requestId === activeRequestId.current) {
            setError("Couldn't load results. Try again.");
            logDevFailure("search", "request", lastError, {
              requestId,
              query: trimmed,
            });
          }
        } finally {
          if (requestId === activeRequestId.current) {
            fetchController.current = null;
            setLoading(false);
          }
        }
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setLoading(false);
          return;
        }
        logDevFailure("search", "request", err, {
          query,
        });
        setError("Couldn't load results. Try again.");
      } finally {
        fetchController.current = null;
      }
    };

    fetchResults();

    // keep URL in sync without causing extra fetches
    const normalizedQuery = normalizeSearchQuery(query);
    if (normalizedQuery && normalizedQuery !== initialQuery) {
      router.replace(`/search?query=${encodeURIComponent(normalizedQuery)}`);
    }
  }, [buildSearchCacheKey, initialQuery, query, userLocation, saveRecentSearch, router]);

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
            : "";

      const matchSource = item.match_source || "product";

      const variantText =
        item.variant || item.variant_name || item.specification || "";

      const productLine = productName
        ? variantText
          ? `${productName} • ${variantText}`
          : productName
        : item.category
          ? `${item.category} store`
          : "Store match";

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
      } else if (matchSource === "variant") {
        stockText = "Variant match";
        stockColor = "bg-blue-400";
      } else if (matchSource === "product") {
        stockText = "Product match";
        stockColor = "bg-blue-400";
      } else {
        stockText = "Store match";
        stockColor = "bg-blue-400";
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
        price:
          item.price !== undefined && item.price !== null && item.price !== ""
            ? item.price
            : null,
        priceLabel:
          item.price !== undefined && item.price !== null && item.price !== ""
            ? `₦${Number(item.price).toLocaleString()}`
            : "Store",
        store: storeName,
        verified: Boolean(item.verified),
        rating: item.rating || "",
        product: productLine,
        matchSource,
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
  }, [results, userLocation]);

  useEffect(() => {
    if (!activeId) return;
    const el = cardRefs.current[String(activeId)];
    if (el && el.scrollIntoView) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeId]);

  const normalizedQuery = normalizeSearchQuery(query);
  const tooShort =
    normalizedQuery.length > 0 && normalizedQuery.length < MIN_QUERY_LEN;
  const showEmptyState =
    !loading &&
    !error &&
    !tooShort &&
    lastCompletedQuery === normalizedQuery &&
    normalizedResults.length === 0;
  const handleBack = useCallback(() => {
    navigateBackOrFallback(router, "/");
  }, [router]);
  const handleShowOnMap = useCallback(
    (result: {
      storeId: number | string;
      latitude?: string | number | null;
      longitude?: string | number | null;
    }) => {
      router.push(buildStorePreviewHref(result));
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

  const handleOpenStore = useCallback(
    (storeId: string | number) => {
      const normalizedStoreId = resolveStoreId(storeId);

      if (!normalizedStoreId) {
        setError("Couldn’t load results");
        logDevFailure("search", "navigation", "Missing store id", {
          storeId,
        });
        return;
      }

      void prefetchStorePageData(normalizedStoreId);
      router.prefetch(`/store/${normalizedStoreId}`);
      router.push(`/store/${normalizedStoreId}`);
    },
    [router],
  );

  return (
    <main
      className="fixed inset-0 w-screen overflow-hidden bg-[#0b1220] font-sans"
      style={
        mounted && viewportHeight
          ? { height: `${viewportHeight}px` }
          : { height: "100vh" }
      }
    >
      <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-[#1a2450]/35 via-[#1a2450]/12 to-[#0f172a]/50 transition-opacity duration-300" />

      {/* Sticky Search Bar */}
      <div
        className="sticky top-0 z-30 px-4 pt-4 sm:px-5"
        style={{
          transform: `translateY(${isScrolled ? "0px" : "0px"})`,
          transition: "transform 280ms ease, box-shadow 280ms ease",
        }}
      >
        <div
          className={`backdrop-blur-xl bg-white/10 border border-white/10 rounded-2xl flex items-center gap-3 px-3.5 py-3.5 transition-shadow ${
            isScrolled
              ? "shadow-[0_16px_36px_rgba(0,0,0,0.45)]"
              : "shadow-[0_10px_26px_rgba(0,0,0,0.25)]"
          }`}
        >
          <button
            type="button"
            onClick={handleBack}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white active:scale-95 transition"
          >
            ←
          </button>
          <TextField
            id="search-page-query"
            label="Search products or stores"
            hideLabel
            value={searchTerm}
            onChange={(nextValue) => {
              const normalizedNextValue = normalizeSearchQuery(nextValue);
              setSearchTerm(nextValue);
              if (normalizedNextValue.length >= MIN_QUERY_LEN) {
                const cacheKey = buildSearchCacheKey(normalizedNextValue, userLocation);
                setLoading(!searchCacheRef.current.has(cacheKey));
              } else {
                setLoading(false);
              }
              logDevInfo("search", "query changed", {
                query: normalizedNextValue,
                source: "search-page",
              });
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                setQuery(normalizeSearchQuery(searchTerm));
              }
            }}
            placeholder="Search products or stores"
            containerClassName="flex-1 space-y-0"
            shellClassName="rounded-xl border-0 bg-white/5 px-3.5 py-2.5 shadow-none focus-within:bg-white/5 focus-within:shadow-none"
            inputClassName="text-white placeholder:text-slate-400"
          />
        </div>
      </div>

      <div className="relative z-20 mt-4 space-y-3 px-4 sm:px-5">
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
        className="relative z-20 mt-3 overflow-y-auto rounded-t-3xl border border-white/10 bg-[#0b1220]/95 px-4 pb-12 pt-5 pr-3 shadow-[0_-16px_40px_rgba(0,0,0,0.55)] backdrop-blur-md scroll-smooth space-y-3 sm:px-5"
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
        <ErrorBoundary
          sectionName="search-results"
          title="Results couldn’t be loaded."
          body="Try refreshing. You can still edit your search."
          resetKey={`${normalizedQuery}:${normalizedResults.length}:${loading}:${error}`}
        >
          <SearchResultsSection
            activeId={activeId}
            cardRefs={cardRefs}
            error={error}
            handleOpenStore={handleOpenStore}
            handleShowOnMap={handleShowOnMap}
            loading={loading}
            normalizedResults={normalizedResults}
            setActiveId={setActiveId}
            showEmptyState={showEmptyState}
            tooShort={tooShort}
            warmStorePage={warmStorePage}
          />
        </ErrorBoundary>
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
