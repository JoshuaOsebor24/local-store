"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import ProductCard from "./components/ProductCard";
import StoreActions from "./components/StoreActions";
import StoreGallery from "./components/StoreGallery";
import InfoRow from "./components/InfoRow";
import type { ProductRow, ProductWithVariants, StoreData } from "./types";

type CartItem = {
  key: string;
  product_id: number;
  variant_id: number | null;
  name: string;
  variant?: string | null;
  price: number;
  quantity: number;
};

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80";

function formatCurrency(value: number) {
  return `₦${value.toLocaleString()}`;
}

export default function StorePage() {
  const [store, setStore] = useState<StoreData | null>(null);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");

  const [cart, setCart] = useState<CartItem[]>([]);
  const params = useParams<{ id: string }>();
  const idParam = params?.id;
  const storeId = Array.isArray(idParam) ? idParam[0] : idParam || "";
  console.debug("StorePage params", { idParam, storeId });

  const apiBases = useMemo(() => {
    const bases: string[] = [];
    if (typeof window !== "undefined") {
      const { protocol, hostname } = window.location;
      bases.push(`${protocol}//${hostname}:5050`);
      bases.push(`${protocol}//${hostname}`);
    }
    if (process.env.NEXT_PUBLIC_API_URL) {
      bases.push(process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, ""));
    }
    bases.push("http://localhost:5050");
    return Array.from(new Set(bases));
  }, []);

  const saveRecentStore = useCallback((data: StoreData) => {
    try {
      const raw = localStorage.getItem("recentStores");
      const parsed = raw ? JSON.parse(raw) : [];
      const filtered = Array.isArray(parsed)
        ? parsed.filter((item) => {
            if (typeof item !== "object" || item === null) return false;
            const itemId = (item as { id?: unknown }).id;
            return String(itemId) !== String(data.id);
          })
        : [];
      const next = [
        {
          id: data.id,
          name: data.store_name,
          subtitle: data.category || data.address || "",
        },
        ...filtered,
      ].slice(0, 6);
      localStorage.setItem("recentStores", JSON.stringify(next));
    } catch (err) {
      console.warn("Could not save recent store", err);
    }
  }, []);

  const normalizeProducts = useCallback(
    (list: ProductWithVariants[], storeCategory?: string | null) => {
      const flattened: ProductRow[] = [];
      list.forEach((p) => {
        const category = p.category ?? storeCategory ?? "General";
        if (p.variants && p.variants.length) {
          p.variants.forEach((v) => {
            flattened.push({
              product_id: p.product_id,
              product_name: p.product_name,
              description: p.description,
              image_url: p.image_url,
              variant_id: v.variant_id,
              variant_name: v.variant_name,
              price:
                typeof v.price === "string"
                  ? Number.parseFloat(v.price)
                  : v.price ?? null,
              stock_quantity:
                typeof v.stock_quantity === "string"
                  ? Number.parseInt(v.stock_quantity, 10)
                  : (v.stock_quantity as number | null),
              in_stock: v.in_stock,
              category,
            });
          });
        } else {
          flattened.push({
            product_id: p.product_id,
            product_name: p.product_name,
            description: p.description,
            image_url: p.image_url,
            variant_id: null,
            variant_name: null,
            price: null,
            stock_quantity: null,
            in_stock: null,
            category,
          });
        }
      });
      return flattened;
    },
    [],
  );

  const fetchStore = useCallback((): (() => void) | undefined => {
    if (!storeId) {
      setLoading(false);
      setError("No store id provided");
      return;
    }
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setError(null);
      let lastError: string | null = null;
      const timeoutId = setTimeout(() => controller.abort("timeout"), 8000);
      for (const base of apiBases) {
        const url = `${base}/stores/${storeId}/full`;
        console.debug("Store fetch attempting", { storeId, base, url });
        try {
          const response = await fetch(url, { signal: controller.signal });
          console.debug("Store fetch response", {
            base,
            url,
            status: response.status,
            ok: response.ok,
          });
          if (!response.ok) {
            lastError = `Failed to load store (status ${response.status})`;
            continue;
          }
          const data = await response.json();
          console.debug("Store fetch success", {
            storeId,
            base,
            url,
            keys: Object.keys(data || {}),
          });
          const storeData = (data.store ?? null) as StoreData | null;
          if (!storeData) {
            lastError = "Store not found";
            console.warn("Store payload missing store", { data });
            continue;
          }
          const productList = Array.isArray(data.products)
            ? (data.products as ProductWithVariants[])
            : [];

          setStore(storeData);
          const flat = normalizeProducts(productList, storeData?.category);
          setProducts(flat);
          saveRecentStore(storeData);
          setError(null);
          setLoading(false);
          clearTimeout(timeoutId);
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            clearTimeout(timeoutId);
            setError("Request timed out");
            setLoading(false);
            return;
          }
          lastError =
            (err instanceof Error ? err.message : null) ||
            lastError ||
            "Could not load store. Please try again.";
          console.warn("Store fetch error", { base, err });
        }
      }
      clearTimeout(timeoutId);
      setError(lastError || "Could not load store");
      setLoading(false);
    };

    load();
    return () => controller.abort();
  }, [apiBases, normalizeProducts, saveRecentStore, storeId]);

  useEffect(() => {
    if (!storeId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    const cleanup = fetchStore();
    return () => {
      if (typeof cleanup === "function") cleanup();
    };
  }, [fetchStore, storeId]);

  const categories = useMemo(() => {
    const unique = new Set<string>();
    unique.add("All");
    products.forEach((p) => {
      if (p.category) unique.add(p.category);
    });
    return Array.from(unique);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return products.filter((item) => {
      const matchesCategory =
        activeCategory === "All" ||
        (item.category || "General") === activeCategory;
      const matchesTerm =
        !term ||
        item.product_name.toLowerCase().includes(term) ||
        (item.variant_name || "").toLowerCase().includes(term) ||
        (item.description || "").toLowerCase().includes(term);
      return matchesCategory && matchesTerm;
    });
  }, [activeCategory, products, searchTerm]);

  const addToCart = useCallback((item: ProductRow) => {
    const key = `${item.product_id}-${item.variant_id ?? "base"}`;
    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) {
        return prev.map((c) =>
          c.key === key ? { ...c, quantity: c.quantity + 1 } : c,
        );
      }
      return [
        ...prev,
        {
          key,
          product_id: item.product_id,
          variant_id: item.variant_id,
          name: item.product_name,
          variant: item.variant_name,
          price: typeof item.price === "number" ? item.price : 0,
          quantity: 1,
        },
      ];
    });
  }, []);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );
  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart],
  );

  const contentReady = !loading && !error && store;
  const heroImage = store?.image_url || FALLBACK_IMAGE;
  const isOpen = store?.is_open ?? true;
  const statusBadge = isOpen ? "bg-emerald-500/15 text-emerald-200" : "bg-rose-500/15 text-rose-200";
  const ratingText =
    typeof store?.rating === "number" ? store.rating.toFixed(1) : store?.rating || "4.5";
  const deliveryTime =
    typeof store?.delivery_time === "number" && store.delivery_time > 0
      ? `${store.delivery_time} mins away`
      : "—";

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100">
      <div className="mx-auto flex max-w-4xl flex-col px-4 pb-28 pt-6">
        <header className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="rounded-full border border-slate-700 bg-slate-800/70 px-4 py-2 text-sm font-semibold text-slate-100 shadow-sm transition hover:border-slate-500 active:scale-95"
          >
            ← Back
          </Link>
          <span className="text-xs uppercase tracking-wide text-slate-400">
            Store
          </span>
        </header>

        {loading ? <SkeletonView /> : null}
        {error ? (
          <ErrorState message={error} onRetry={fetchStore} />
        ) : null}

        {contentReady ? (
          <>
            <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/70 shadow-2xl shadow-blue-900/30">
              <div
                className="absolute inset-0 opacity-60"
                style={{
                  backgroundImage: `linear-gradient(135deg, rgba(37,99,235,0.35), rgba(14,165,233,0.18)), url(${heroImage})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                  filter: "blur(0px)",
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-b from-slate-950/40 via-slate-950/65 to-slate-950" />
              <div className="relative space-y-6 px-4 py-6">
                <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                  <div className="space-y-2 w-full">
                    <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Store</p>
                    <div className="flex items-start justify-between gap-3">
                      <h1 className="text-2xl font-bold leading-tight text-white">{store.store_name}</h1>
                      {store.verified && (
                        <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200 whitespace-nowrap">
                          Verified
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-sm text-slate-200">
                      <span className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-amber-200">
                        ⭐ {ratingText}
                      </span>
                      <span className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${statusBadge}`}>
                        <span className={`h-2 w-2 rounded-full ${isOpen ? "bg-emerald-400" : "bg-rose-400"}`} />
                        {isOpen ? "Open now" : "Closed"}
                      </span>
                      <span className="text-slate-300">{deliveryTime}</span>
                    </div>
                    <p className="text-sm text-slate-300">{store.category || "Local store"}</p>
                    <p className="text-xs text-slate-400">{store.address || "Address unavailable"}</p>
                  </div>
                  <StoreActions store={store} />
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="overflow-hidden rounded-2xl border border-slate-800/70 bg-slate-900/70 shadow-lg shadow-black/30">
                    <img
                      src={heroImage}
                      alt={store.store_name}
                      className="h-48 w-full object-cover"
                      loading="lazy"
                    />
                  </div>
                  <StoreGallery
                    featured={products.slice(0, 3)}
                    fallbackImage={FALLBACK_IMAGE}
                  />
                </div>
              </div>
            </section>

            <section className="sticky top-0 z-20 -mx-4 mb-4 mt-6 border-b border-slate-800 bg-slate-900/85 px-4 pb-3 pt-2 backdrop-blur-xl">
              <div className="flex items-center gap-2 rounded-2xl bg-slate-800/80 px-3 py-2 ring-1 ring-slate-700 transition focus-within:ring-blue-400">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  className="h-5 w-5 text-slate-400"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m16.5 16.5 4 4" />
                </svg>
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search products in this store"
                  className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
                />
              </div>
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`flex-shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      activeCategory === cat
                        ? "bg-blue-500 text-white shadow-md shadow-blue-900/40"
                        : "bg-slate-800/80 text-slate-200 ring-1 ring-slate-700 hover:ring-slate-500"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-100">
                  Products
                </h2>
                <span className="text-xs text-slate-400">
                  {filteredProducts.length} items
                </span>
              </div>

              {filteredProducts.length === 0 ? (
                <EmptyState query={searchTerm} />
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {filteredProducts.map((item, idx) => (
                    <div
                      key={`${item.product_id}-${item.variant_id ?? "base"}`}
                      className="animate-[fadeIn_0.4s_ease-out] motion-reduce:animate-none"
                      style={{ animationDelay: `${idx * 60}ms` }}
                    >
                      <ProductCard
                        item={item}
                        fallbackImage={FALLBACK_IMAGE}
                        onAdd={() => addToCart(item)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="mt-8 space-y-3">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
                Details
              </h3>
              <InfoRow
                label="Address"
                value={store.address || "Not provided"}
                icon="M3 5h18M3 12h18M3 19h18"
              />
              <InfoRow
                label="Delivery"
                value={
                  store.delivery_fee
                    ? `${formatCurrency(Number(store.delivery_fee))} delivery fee`
                    : "Delivery available"
                }
                hint={
                  store.delivery_time
                    ? `${store.delivery_time} mins`
                    : undefined
                }
                icon="M12 6v12m6-6H6"
              />
              <InfoRow
                label="Contact"
                value={store.phone_number || "No phone number"}
                icon="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.12A19.5 19.5 0 0 1 3.2 8.81a2 2 0 0 1 .45-2.11l3-3A2 2 0 0 1 8.91 3h3.09a2 2 0 0 1 2 1.72l.6 4a2 2 0 0 1-.55 1.64l-1.27 1.27a16 16 0 0 0 5.66 5.66l1.27-1.27a2 2 0 0 1 1.64-.55l4 .6A2 2 0 0 1 22 16.92Z"
              />
            </section>
          </>
        ) : null}
      </div>

      {cartCount > 0 ? (
        <div className="fixed inset-x-4 bottom-6 z-30 rounded-2xl bg-blue-600/95 px-4 py-3 text-white shadow-2xl shadow-blue-900/50 backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold">
                {cartCount} item{cartCount > 1 ? "s" : ""}
              </span>
              <span className="text-lg font-semibold">
                {formatCurrency(cartTotal)}
              </span>
            </div>
            <Link
              href="/cart"
              className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-blue-600 shadow-md shadow-white/30 transition active:scale-95"
            >
              View Cart
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SkeletonView() {
  return (
    <div className="space-y-4">
      <div className="shimmer h-56 w-full rounded-3xl bg-slate-800/60" />
      <div className="flex gap-2">
        <div className="shimmer h-10 w-24 rounded-full bg-slate-800/60" />
        <div className="shimmer h-10 w-24 rounded-full bg-slate-800/60" />
      </div>
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="shimmer h-24 w-full rounded-2xl bg-slate-800/60"
        />
      ))}
    </div>
  );
}

function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 text-center">
      <p className="text-sm text-slate-200">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 rounded-full bg-blue-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-400 active:scale-95"
      >
        Retry
      </button>
    </div>
  );
}

function EmptyState({ query }: { query: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-4 py-10 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-800/70 text-slate-300">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          className="h-6 w-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M21 21 15 15" />
          <circle cx="10" cy="10" r="6" />
        </svg>
      </div>
      <p className="mt-3 text-sm font-semibold text-slate-100">
        {query ? "No matches found" : "No products yet"}
      </p>
      <p className="text-xs text-slate-400">
        {query ? "Try a different keyword" : "New items will appear here"}
      </p>
    </div>
  );
}
