"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BackButton from "../../components/BackButton";
import Button from "../../components/Button";
import EmptyStateCard from "../../components/EmptyState";
import ErrorBoundary from "../../components/ErrorBoundary";
import InlineNotice from "../../components/InlineNotice";
import OnboardingHint from "../../components/OnboardingHint";
import SectionHeader from "../../components/SectionHeader";
import TextField from "../../components/TextField";
import { getApiBase } from "../../lib/apiBase";
import { useAuthState } from "../../lib/auth";
import { optimizeImageFile } from "../../lib/imageUpload";
import { APP_MESSAGES } from "../../lib/messages";
import { useOnboardingHint } from "../../lib/onboardingHints";
import { fetchOwnerStores } from "../../lib/ownerStore";
import { getAuthRoleCapabilities } from "../../lib/roles";
import { updateStoredUser } from "../../lib/session";
import ImageSourceSheet from "./components/ImageSourceSheet";
import OwnerProductCard from "./components/OwnerProductCard";
import ProductCard from "./components/ProductCard";
import StoreActions from "./components/StoreActions";
import InfoRow from "./components/InfoRow";
import {
  areStoreOwnerFeaturesEnabled,
  isTestModeRouteDisabled,
  TestModeDisabledPage,
} from "../../lib/testMode";
import {
  getStoreById,
  getStoreProducts,
  storesCache,
} from "../../lib/stores";
import type {
  ProductRow,
  ProductWithVariants,
  StoreData,
  VariantRow,
} from "./types";

type EditableImageTarget =
  | { kind: "store-header"; index: number; title: string };
type ExpandedHeaderImage =
  | { imageUrl: string; label: string; storeName: string }
  | null;

type OwnerNotice =
  | {
      type: "success" | "error";
      message: string;
    }
  | null;

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80";
const STORE_HEADER_IMAGE_SLOT_COUNT = 4;

function normalizeHeaderImageValue(value: string | null | undefined) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function normalizeStoreHeaderImages(
  value: Array<string | null> | null | undefined,
  fallbackImageUrl?: string | null,
) {
  const normalized = (Array.isArray(value) ? value : [])
    .slice(0, STORE_HEADER_IMAGE_SLOT_COUNT)
    .map((item) => normalizeHeaderImageValue(item));
  const compact = normalized.filter(Boolean);

  if (compact.length > 0) {
    return compact;
  }

  const fallback = normalizeHeaderImageValue(fallbackImageUrl);
  return fallback ? [fallback] : [];
}

function getPrimaryHeaderImage(
  headerImages: Array<string | null>,
  fallbackImageUrl?: string | null,
) {
  return (
    headerImages.find((item): item is string => Boolean(normalizeHeaderImageValue(item))) ||
    normalizeHeaderImageValue(fallbackImageUrl)
  );
}

function replaceHeaderImageAtIndex(
  headerImages: Array<string | null>,
  index: number,
  nextImageUrl: string | null,
) {
  const nextHeaderImages = [...normalizeStoreHeaderImages(headerImages)];
  const normalizedNextImage = normalizeHeaderImageValue(nextImageUrl);

  if (!normalizedNextImage) {
    nextHeaderImages.splice(index, 1);
    return nextHeaderImages;
  }

  nextHeaderImages[index] = normalizedNextImage;
  return nextHeaderImages.filter(Boolean).slice(0, STORE_HEADER_IMAGE_SLOT_COUNT);
}

function formatCurrency(value: number) {
  return `₦${value.toLocaleString()}`;
}

function normalizeVariant(variant: VariantRow) {
  return {
    ...variant,
    price:
      typeof variant.price === "string"
        ? Number.parseFloat(variant.price)
        : (variant.price ?? null),
    stock_quantity:
      typeof variant.stock_quantity === "string"
        ? Number.parseInt(variant.stock_quantity, 10)
        : (variant.stock_quantity ?? null),
  };
}

function StoreCatalogSections({
  deletingProductId,
  error,
  fetchStoreDetails,
  fetchStoreProducts,
  filteredOwnerProducts,
  filteredPublicProducts,
  handleCheckAvailability,
  handleDeleteProduct,
  isOwnerPreviewMode,
  isOwnerView,
  ownerNotice,
  productsLoading,
  router,
  searchTerm,
  store,
}: {
  deletingProductId: number | null;
  error: string | null;
  fetchStoreDetails: () => (() => void) | undefined;
  fetchStoreProducts: () => (() => void) | undefined;
  filteredOwnerProducts: ProductWithVariants[];
  filteredPublicProducts: ProductWithVariants[];
  handleCheckAvailability: (product: ProductRow) => void;
  handleDeleteProduct: (productId: number) => void;
  isOwnerPreviewMode: boolean;
  isOwnerView: boolean;
  ownerNotice: OwnerNotice;
  productsLoading: boolean;
  router: ReturnType<typeof useRouter>;
  searchTerm: string;
  store: StoreData | null;
}) {
  return (
    <>
      <section className="mt-6 space-y-4 border-t border-white/5 pt-6">
        <SectionHeader
          title="Products"
          subtitle={
            productsLoading
              ? "Loading products..."
              : isOwnerView
              ? `${filteredOwnerProducts.length} products`
              : `${filteredPublicProducts.length} products`
          }
          action={
            isOwnerView && store ? (
              <Button
                type="button"
                onClick={() => router.push(`/store/products/add?store=${store.id}`)}
                variant="secondary"
                className="rounded-full px-4 py-2 text-sm"
              >
                Add Product
              </Button>
            ) : undefined
          }
        />

        {error && !store ? (
          <ErrorState
            message={error}
            onRetry={() => {
              fetchStoreDetails();
              fetchStoreProducts();
            }}
          />
        ) : null}

        {ownerNotice ? (
          <InlineNotice tone={ownerNotice.type === "error" ? "error" : "success"}>
            {ownerNotice.message}
          </InlineNotice>
        ) : null}

        {productsLoading ? (
          <ProductSkeletonList />
        ) : isOwnerView ? (
          filteredOwnerProducts.length === 0 ? (
            <>
              <EmptyState query={searchTerm} />
              <Button
                type="button"
                onClick={() => store && router.push(`/store/products/add?store=${store.id}`)}
                variant="secondary"
                fullWidth
                className="mt-5"
              >
                Add Product
              </Button>
            </>
          ) : (
            <div className="space-y-4">
              {filteredOwnerProducts.map((product) => (
                <OwnerProductCard
                  key={product.product_id}
                  product={product}
                  fallbackImage={FALLBACK_IMAGE}
                  deleting={deletingProductId === product.product_id}
                  onEdit={() =>
                    store &&
                    router.push(
                      `/store/products/add?store=${store.id}&product=${product.product_id}`,
                    )
                  }
                  onDelete={() => {
                    void handleDeleteProduct(product.product_id);
                  }}
                />
              ))}
            </div>
          )
        ) : filteredPublicProducts.length === 0 ? (
          <EmptyState query={searchTerm} />
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {filteredPublicProducts.map((product, idx) => (
              <div
                key={product.product_id}
                className="animate-[fadeIn_0.4s_ease-out] motion-reduce:animate-none"
                style={{ animationDelay: `${idx * 60}ms` }}
              >
                <ProductCard
                  product={product}
                  fallbackImage={FALLBACK_IMAGE}
                  onCheckAvailability={handleCheckAvailability}
                  disableCheckAvailability={isOwnerPreviewMode}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mt-6 space-y-3 border-t border-white/5 pt-6">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          Details
        </h3>
        {store ? (
          <>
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
          </>
        ) : (
          <StoreDetailsSkeleton />
        )}
      </section>
    </>
  );
}

function StorePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const apiBase = getApiBase();
  const authState = useAuthState();
  const roleCapabilities = getAuthRoleCapabilities(authState);
  const [store, setStore] = useState<StoreData | null>(null);
  const [productGroups, setProductGroups] = useState<ProductWithVariants[]>([]);
  const [storeLoading, setStoreLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [ownerStoreIds, setOwnerStoreIds] = useState<string[]>([]);
  const [ownerNotice, setOwnerNotice] = useState<OwnerNotice>(null);
  const [deletingProductId, setDeletingProductId] = useState<number | null>(null);
  const [imageTarget, setImageTarget] = useState<EditableImageTarget | null>(null);
  const [expandedHeaderImage, setExpandedHeaderImage] = useState<ExpandedHeaderImage>(null);
  const [isSavingImage, setIsSavingImage] = useState(false);
  const [resolvedApiBase, setResolvedApiBase] = useState(apiBase);

  const activeStoreRequestId = useRef(0);
  const activeProductsRequestId = useRef(0);
  const pageOpenedAtRef = useRef(
    typeof performance !== "undefined" ? performance.now() : Date.now(),
  );
  const firstProductRenderLoggedRef = useRef(false);
  const pendingImageTargetRef = useRef<EditableImageTarget | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const params = useParams<{ id: string }>();
  const idParam = params?.id;
  const storeId = Array.isArray(idParam) ? idParam[0] : idParam || "";
  const isPreviewMode = searchParams.get("preview") === "1";
  // Temporary performance-debug logs for store page timing.
  console.log("store-page-opened", { idParam, storeId });

  const primaryApiBase = resolvedApiBase || apiBase;
  const isStoreOwner = roleCapabilities.isStoreOwner;
  const isOwnedByCurrentUser = ownerStoreIds.includes(String(storeId));
  const isOwnerView = isOwnedByCurrentUser && !isPreviewMode;
  const isOwnerPreviewMode = isOwnedByCurrentUser && isPreviewMode;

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

  const normalizeProductGroups = useCallback((list: ProductWithVariants[]) => {
    return list.map((product) => ({
      ...product,
      category: product.category ?? null,
      variants: Array.isArray(product.variants)
        ? product.variants.map(normalizeVariant)
        : [],
    }));
  }, []);

  const fetchStoreDetails = useCallback((): (() => void) | undefined => {
    if (!storeId) {
      setStore(null);
      setStoreLoading(false);
      setError("We couldn't find this store.");
      return;
    }

    const controller = new AbortController();
    const requestId = ++activeStoreRequestId.current;
    let cancelled = false;
    const requestStartedAt =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    const cachedStoreEntry = storesCache.details.get(String(storeId));

    if (cachedStoreEntry) {
      console.log("Store details cache hit", {
        storeId,
        age_ms: Date.now() - cachedStoreEntry.cachedAt,
        background_refresh: true,
      });
      setResolvedApiBase(cachedStoreEntry.apiBase);
      setStore(cachedStoreEntry.store);
      setError(null);
      setStoreLoading(false);
    } else {
      setStoreLoading(true);
    }

    setError(null);

    const load = async () => {
      try {
        // Temporary performance-debug logs for store page timing.
        console.time(`fetch-store:${storeId}`);
        console.log("store-request-start", { storeId });
        const result = await getStoreById(storeId, {
          apiBase,
          signal: controller.signal,
          timeoutMs: 15000,
        });

        if (cancelled || requestId !== activeStoreRequestId.current) {
          return;
        }

        if (!result.success) {
          setStore(null);
          setError(
            result.status === 404
              ? "We couldn't find this store."
              : result.error || `Failed to load store (status ${result.status})`,
          );
          setStoreLoading(false);
          return;
        }

        const storeData = result.data?.store ?? null;

        if (!storeData) {
          console.warn("Store payload missing store", {
            responseApiBase: apiBase,
            storeId,
          });
          setStore(null);
          setError("We couldn't find this store.");
          setStoreLoading(false);
          return;
        }

        storesCache.details.set(String(storeId), {
          cachedAt: Date.now(),
          apiBase,
          store: storeData,
        });
        setResolvedApiBase(apiBase);
        setStore(storeData);
        const requestFinishedAt =
          typeof performance !== "undefined" ? performance.now() : Date.now();
        console.log("Store request finished", {
          storeId,
          resolvedApiBase: apiBase,
          storeName: storeData.store_name,
          request_duration_ms: Number((requestFinishedAt - requestStartedAt).toFixed(1)),
        });
        console.timeEnd(`fetch-store:${storeId}`);
        setError(null);
        setStoreLoading(false);
      } catch (err) {
        console.timeEnd(`fetch-store:${storeId}`);
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }

        if (cancelled || requestId !== activeStoreRequestId.current) {
          return;
        }

        console.warn("Store request failed", { err, storeId });
        if (!cachedStoreEntry) {
          setStore(null);
        }
        setError(
          err instanceof Error ? err.message : "Could not load this store.",
        );
        setStoreLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [apiBase, storeId]);

  const fetchStoreProducts = useCallback((): (() => void) | undefined => {
    if (!storeId) {
      setProductGroups([]);
      setProductsLoading(false);
      return;
    }

    const controller = new AbortController();
    const requestId = ++activeProductsRequestId.current;
    let cancelled = false;
    const requestStartedAt =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    const cachedProductsEntry = storesCache.products.get(String(storeId));

    if (cachedProductsEntry) {
      console.log("Store products cache hit", {
        storeId,
        age_ms: Date.now() - cachedProductsEntry.cachedAt,
        background_refresh: true,
      });
      setResolvedApiBase(cachedProductsEntry.apiBase);
      setProductGroups(normalizeProductGroups(cachedProductsEntry.products));
      setProductsLoading(false);
    } else {
      setProductsLoading(true);
    }

    const load = async () => {
      try {
        // Temporary performance-debug logs for store page timing.
        console.time(`fetch-products:${storeId}`);
        console.log("products-request-start", { storeId });
        const result = await getStoreProducts(storeId, {
          apiBase,
          signal: controller.signal,
          timeoutMs: 15000,
        });

        if (cancelled || requestId !== activeProductsRequestId.current) {
          return;
        }

        if (!result.success) {
          throw new Error(
            result.error || `Failed to load products (status ${result.status})`,
          );
        }

        const productList = Array.isArray(result.data?.products)
          ? result.data.products.map((product) => ({
              product_id: product.product_id,
              product_name: product.product_name,
              category: null,
              description: null,
              image_url: product.image_url,
              variants: Array.isArray(product.variants)
                ? product.variants.map((variant) => ({
                    variant_id: variant.variant_id ?? null,
                    variant_name: variant.variant_name ?? null,
                    price: variant.price ?? null,
                    stock_quantity: null,
                    in_stock: null,
                  }))
                : [],
            }))
          : [];
        storesCache.products.set(String(storeId), {
          cachedAt: Date.now(),
          apiBase,
          products: productList,
        });
        setResolvedApiBase(apiBase);
        setProductGroups(normalizeProductGroups(productList));
        const requestFinishedAt =
          typeof performance !== "undefined" ? performance.now() : Date.now();
        console.log("Products request finished", {
          storeId,
          productCount: productList.length,
          request_duration_ms: Number((requestFinishedAt - requestStartedAt).toFixed(1)),
        });
        console.timeEnd(`fetch-products:${storeId}`);
        setProductsLoading(false);
      } catch (err) {
        console.timeEnd(`fetch-products:${storeId}`);
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }

        if (cancelled || requestId !== activeProductsRequestId.current) {
          return;
        }

        console.warn("Products request failed", { err, storeId });
        if (!cachedProductsEntry) {
          setProductGroups([]);
        }
        setProductsLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [apiBase, normalizeProductGroups, storeId]);

  useEffect(() => {
    if (!storeId) return;

    console.log("store-page-parallel-fetch-start", { storeId });
    const cleanupStore = fetchStoreDetails();
    const cleanupProducts = fetchStoreProducts();

    return () => {
      if (typeof cleanupStore === "function") cleanupStore();
      if (typeof cleanupProducts === "function") cleanupProducts();
    };
  }, [fetchStoreDetails, fetchStoreProducts, storeId]);

  useEffect(() => {
    // Temporary performance-debug logs for total store page timing.
    console.time(`store-page-load:${storeId}`);
    return () => {
      try {
        console.timeEnd(`store-page-load:${storeId}`);
      } catch {}
    };
  }, [storeId]);

  useEffect(() => {
    console.log("Store page mode detected", {
      storeId,
      isStoreOwner,
      storeOwnerFeaturesEnabled: areStoreOwnerFeaturesEnabled(),
      hasAuthToken: Boolean(authState.token),
    });
  }, [authState.token, isStoreOwner, storeId]);

  useEffect(() => {
    const storeOwnerFeaturesEnabled = areStoreOwnerFeaturesEnabled();
    const token = authState.token;

    if (!token) {
      setOwnerStoreIds([]);
      console.log("fetchOwnerStores skipped", {
        reason: "store-page",
        storeId,
        cause: "missing-auth-token",
      });
      return;
    }

    if (!storeOwnerFeaturesEnabled) {
      setOwnerStoreIds([]);
      console.log("fetchOwnerStores skipped", {
        reason: "store-page",
        storeId,
        cause: "store-owner-features-disabled-in-test-mode",
      });
      return;
    }

    if (!isStoreOwner) {
      setOwnerStoreIds([]);
      console.log("fetchOwnerStores skipped", {
        reason: "store-page",
        storeId,
        cause: "user-is-not-store-owner",
      });
      return;
    }

    const controller = new AbortController();

    const loadOwnerStores = async () => {
      try {
        const result = await fetchOwnerStores({
          apiBase: primaryApiBase,
          reason: "store-page",
          signal: controller.signal,
          token,
        });

        if (result.status === "ok") {
          setOwnerStoreIds(result.stores.map((item) => String(item.id)));
          updateStoredUser({
            isStoreOwner: result.stores.length > 0,
            primary_store_id: result.stores[0]?.id ?? null,
          });
          return;
        }

        setOwnerStoreIds([]);
        updateStoredUser({
          isStoreOwner: false,
          primary_store_id: null,
        });
      } catch (ownerError) {
        if (ownerError instanceof DOMException && ownerError.name === "AbortError") {
          return;
        }

        console.warn("Store owner view fetch failed", {
          storeId,
          message:
            ownerError instanceof Error ? ownerError.message : String(ownerError),
        });
        setOwnerStoreIds([]);
      }
    };

    loadOwnerStores();

    return () => {
      controller.abort();
    };
  }, [authState.token, isStoreOwner, primaryApiBase, storeId]);

  useEffect(() => {
    if (store) {
      saveRecentStore(store);
    }
  }, [saveRecentStore, store]);

  useEffect(() => {
    if (productsLoading || firstProductRenderLoggedRef.current) {
      return;
    }

    firstProductRenderLoggedRef.current = true;
    const renderedAt =
      typeof performance !== "undefined" ? performance.now() : Date.now();

    console.log("store-first-product-render", {
      storeId,
      productCount: productGroups.length,
      first_product_render_ms: Number((renderedAt - pageOpenedAtRef.current).toFixed(1)),
    });
    try {
      console.timeEnd(`store-page-load:${storeId}`);
    } catch {}
  }, [productGroups.length, productsLoading, storeId]);

  const contentReady = !storeLoading && !error && store;
  const showStoreShell = Boolean(store) || storeLoading;

  useEffect(() => {
    if (!contentReady || !store) {
      return;
    }

    const renderedAt =
      typeof performance !== "undefined" ? performance.now() : Date.now();

    console.log("store-page-render-complete", {
      storeId,
      storeName: store.store_name,
      productCount: productGroups.length,
      ownerView: isOwnerView,
      previewMode: isPreviewMode,
      render_duration_ms: Number((renderedAt - pageOpenedAtRef.current).toFixed(1)),
    });
  }, [contentReady, isOwnerView, isPreviewMode, productGroups.length, store, storeId]);

  const categories = useMemo(() => {
    const unique = new Set<string>();
    unique.add("All");
    productGroups.forEach((product) => {
      const category = product.category || store?.category || "General";
      if (category) unique.add(category);
    });
    return Array.from(unique);
  }, [productGroups, store?.category]);

  const filteredOwnerProducts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return productGroups.filter((product) => {
      const productCategory = product.category || store?.category || "General";
      const matchesCategory =
        activeCategory === "All" ||
        productCategory === activeCategory;
      const matchesTerm =
        !term ||
        product.product_name.toLowerCase().includes(term) ||
        (product.description || "").toLowerCase().includes(term) ||
        product.variants.some((variant) =>
          (variant.variant_name || "").toLowerCase().includes(term),
        );

      return matchesCategory && matchesTerm;
    });
  }, [activeCategory, productGroups, searchTerm, store?.category]);

  const filteredPublicProducts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return productGroups.filter((product) => {
      const productCategory = product.category || store?.category || "General";
      const matchesCategory =
        activeCategory === "All" ||
        productCategory === activeCategory;
      const matchesTerm =
        !term ||
        product.product_name.toLowerCase().includes(term) ||
        (product.description || "").toLowerCase().includes(term) ||
        product.variants.some((variant) =>
          (variant.variant_name || "").toLowerCase().includes(term),
        );
      return matchesCategory && matchesTerm;
    });
  }, [activeCategory, productGroups, searchTerm, store?.category]);

  const handleCheckAvailability = useCallback(
    (item: ProductRow) => {
      const searchParams = new URLSearchParams();

      searchParams.set("store", String(storeId));
      searchParams.set("productId", String(item.product_id));
      searchParams.set("product", item.product_name);

      if (item.variant_id !== null) {
        searchParams.set("variantId", String(item.variant_id));
      }

      if (item.variant_name) {
        searchParams.set("variant", item.variant_name);
      }

      if (typeof item.price === "number" && Number.isFinite(item.price)) {
        searchParams.set("price", String(item.price));
      }

      router.push(`/chats?${searchParams.toString()}`);
    },
    [router, storeId],
  );
  const { isVisible: isScrollHintVisible, dismiss: dismissScrollHint } =
    useOnboardingHint("store-scroll-products", {
      enabled: Boolean(contentReady),
      autoHideMs: 4200,
      delayMs: 680,
    });
  const storeHeaderImages = useMemo(
    () => normalizeStoreHeaderImages(store?.header_images, store?.image_url),
    [store?.header_images, store?.image_url],
  );
  const heroImage = getPrimaryHeaderImage(storeHeaderImages, store?.image_url) || FALLBACK_IMAGE;
  const showHeaderImageGallery = isOwnerView || storeHeaderImages.length > 1;
  const usePhotoHeroBackground = !showHeaderImageGallery;
  const canAddHeaderImage =
    isOwnerView && storeHeaderImages.length < STORE_HEADER_IMAGE_SLOT_COUNT;
  const headerTileCount = storeHeaderImages.length + (canAddHeaderImage ? 1 : 0);
  const isOpen = store?.is_open ?? true;
  const statusBadge = isOpen
    ? "bg-emerald-500/15 text-emerald-200"
    : "bg-rose-500/15 text-rose-200";
  const ratingText =
    typeof store?.rating === "number"
      ? store.rating.toFixed(1)
      : store?.rating || "4.5";
  const deliveryTime =
    typeof store?.delivery_time === "number" && store.delivery_time > 0
      ? `${store.delivery_time} mins away`
      : "—";

  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }

    const previousOverflow = document.body.style.overflow;

    if (expandedHeaderImage) {
      document.body.style.overflow = "hidden";
    }

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [expandedHeaderImage]);

  useEffect(() => {
    if (typeof window === "undefined" || !isScrollHintVisible) {
      return;
    }

    const handleScroll = () => {
      if (window.scrollY > 72) {
        dismissScrollHint();
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, [dismissScrollHint, isScrollHintVisible]);

  const removeProductLocally = useCallback((productId: number) => {
    setProductGroups((prev) =>
      prev.filter((product) => product.product_id !== productId),
    );
  }, []);

  const handleDeleteProduct = useCallback(
    async (productId: number) => {
      if (!window.confirm("Are you sure you want to delete this product?")) {
        return;
      }

      const token = authState.token;

      if (!token) {
        setOwnerNotice({
          type: "error",
          message: "Something went wrong. Please try again.",
        });
        return;
      }

      setDeletingProductId(productId);
      setOwnerNotice(null);

      try {
        const response = await fetch(`${primaryApiBase}/products/${productId}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        const data = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(data?.message || "Delete failed");
        }

        setOwnerNotice({
          type: "success",
          message: "Product deleted successfully.",
        });
        removeProductLocally(productId);
      } catch (deleteError) {
        console.error("Delete product failed", deleteError);
        setOwnerNotice({
          type: "error",
          message: "Something went wrong. Please try again.",
        });
      } finally {
        setDeletingProductId(null);
      }
    },
    [authState.token, primaryApiBase, removeProductLocally],
  );

  const beginImageSelection = (target: EditableImageTarget) => {
    setImageTarget(target);
  };

  const handleChooseCamera = () => {
    pendingImageTargetRef.current = imageTarget;
    setImageTarget(null);
    window.requestAnimationFrame(() => {
      cameraInputRef.current?.click();
    });
  };

  const handleChooseGallery = () => {
    pendingImageTargetRef.current = imageTarget;
    setImageTarget(null);
    window.requestAnimationFrame(() => {
      galleryInputRef.current?.click();
    });
  };

  const handleDeleteHeaderImage = useCallback(async () => {
    const target = imageTarget;

    if (!target || !store) {
      return;
    }

    const token = authState.token;

    if (!token) {
      setOwnerNotice({
        type: "error",
        message: "Something went wrong. Please try again.",
      });
      return;
    }

    const existingHeaderImages = normalizeStoreHeaderImages(
      store.header_images,
      store.image_url,
    );
    const hasImageAtTarget = Boolean(existingHeaderImages[target.index]);

    if (!hasImageAtTarget) {
      setImageTarget(null);
      return;
    }

    setIsSavingImage(true);
    setOwnerNotice(null);
    setImageTarget(null);
    const previousHeaderImages = existingHeaderImages;
    const nextHeaderImages = replaceHeaderImageAtIndex(
      existingHeaderImages,
      target.index,
      null,
    );
    const nextPrimaryImage = getPrimaryHeaderImage(nextHeaderImages, null);

    setStore((currentStore) =>
      currentStore
        ? {
            ...currentStore,
            image_url: nextPrimaryImage,
            header_images: nextHeaderImages,
          }
        : currentStore,
    );

    try {
      const response = await fetch(`${primaryApiBase}/stores/${store.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          image_url: nextPrimaryImage,
          header_images: nextHeaderImages,
        }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(data?.message || "Image delete failed");
      }

      const persistedHeaderImages = normalizeStoreHeaderImages(
        data?.store?.header_images,
        data?.store?.image_url ?? nextPrimaryImage,
      );
      const persistedPrimaryImage =
        getPrimaryHeaderImage(persistedHeaderImages, data?.store?.image_url) ??
        nextPrimaryImage;

      setStore((currentStore) =>
        currentStore
          ? {
              ...currentStore,
              ...(data?.store ?? {}),
              image_url: persistedPrimaryImage,
              header_images: persistedHeaderImages,
            }
          : currentStore,
      );
      setOwnerNotice({
        type: "success",
        message: `Header image ${target.index + 1} deleted.`,
      });
    } catch (imageError) {
      console.error("Owner image delete failed", imageError);
      setStore((currentStore) =>
        currentStore
          ? {
              ...currentStore,
              image_url: getPrimaryHeaderImage(previousHeaderImages, store.image_url),
              header_images: previousHeaderImages,
            }
          : currentStore,
      );
      setOwnerNotice({
        type: "error",
        message: "Something went wrong. Please try again.",
      });
    } finally {
      setIsSavingImage(false);
    }
  }, [authState.token, imageTarget, primaryApiBase, store]);

  const handleImageFile = useCallback(
    async (file: File | null) => {
      const target = pendingImageTargetRef.current;
      pendingImageTargetRef.current = null;

      if (!target || !file || !store) {
        return;
      }

      const token = authState.token;

      if (!token) {
        setOwnerNotice({
          type: "error",
          message: "Something went wrong. Please try again.",
        });
        return;
      }

      setIsSavingImage(true);
      setOwnerNotice(null);
      const previousHeaderImages = normalizeStoreHeaderImages(
        store.header_images,
        store.image_url,
      );

      try {
        const optimizedImage = await optimizeImageFile(file, {
          maxDimension: 1400,
          quality: 0.84,
        });
        const nextHeaderImages = replaceHeaderImageAtIndex(
          previousHeaderImages,
          target.index,
          optimizedImage,
        );
        const nextPrimaryImage = getPrimaryHeaderImage(nextHeaderImages, store.image_url);

        setStore((currentStore) =>
          currentStore
            ? {
                ...currentStore,
                image_url: nextPrimaryImage,
                header_images: nextHeaderImages,
              }
            : currentStore,
        );

        const response = await fetch(`${primaryApiBase}/stores/${store.id}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            image_url: nextPrimaryImage,
            header_images: nextHeaderImages,
          }),
        });
        const data = await response.json().catch(() => null);

        if (!response.ok) {
          console.error("Owner image update response failed", {
            target,
            status: response.status,
            statusText: response.statusText,
            body: data,
          });
          throw new Error(data?.message || "Image update failed");
        }
        const persistedHeaderImages = normalizeStoreHeaderImages(
          data?.store?.header_images,
          data?.store?.image_url ?? nextPrimaryImage,
        );
        const persistedPrimaryImage =
          getPrimaryHeaderImage(persistedHeaderImages, data?.store?.image_url) ??
          nextPrimaryImage;

        setStore((currentStore) =>
          currentStore
            ? {
                ...currentStore,
                ...(data?.store ?? {}),
                image_url: persistedPrimaryImage,
                header_images: persistedHeaderImages,
              }
            : currentStore,
        );

        setOwnerNotice({
          type: "success",
          message: `Header image ${target.index + 1} updated.`,
        });
      } catch (imageError) {
        console.error("Owner image update failed", imageError);
        setStore((currentStore) =>
          currentStore
            ? {
                ...currentStore,
                image_url: getPrimaryHeaderImage(previousHeaderImages, store.image_url),
                header_images: previousHeaderImages,
              }
            : currentStore,
        );
        setOwnerNotice({
          type: "error",
          message: "Something went wrong. Please try again.",
        });
      } finally {
        setIsSavingImage(false);
        if (cameraInputRef.current) {
          cameraInputRef.current.value = "";
        }
        if (galleryInputRef.current) {
          galleryInputRef.current.value = "";
        }
      }
    },
    [authState.token, primaryApiBase, store],
  );

  return (
    <div className="min-h-[100svh] bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100">
      <div className="mx-auto flex max-w-4xl flex-col px-5 pb-28 pt-6">
        <header className="mb-6 flex items-center justify-between">
          <BackButton
            className="rounded-full border border-slate-700 bg-slate-800/70 px-4 py-2 text-sm font-semibold text-slate-100 shadow-sm transition hover:border-slate-500 active:scale-95"
          >
            ← Back
          </BackButton>
          <span className="text-xs uppercase tracking-wide text-slate-400">
            {isOwnerView ? "My Store" : "Store"}
          </span>
        </header>

        {error && !storeLoading && !store ? (
          <ErrorState
            message={error}
            onRetry={() => {
              fetchStoreDetails();
              fetchStoreProducts();
            }}
          />
        ) : null}

        {showStoreShell ? (
          <>
            <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/70 shadow-2xl shadow-blue-900/30">
              {store ? (
                <div
                  className="absolute inset-0 opacity-60"
                  style={{
                    backgroundImage: usePhotoHeroBackground
                      ? `linear-gradient(135deg, rgba(37,99,235,0.35), rgba(14,165,233,0.18)), url(${heroImage})`
                      : "linear-gradient(135deg, rgba(37,99,235,0.35), rgba(14,165,233,0.18))",
                    backgroundSize: usePhotoHeroBackground ? "cover" : "auto",
                    backgroundPosition: "center",
                    filter: "blur(0px)",
                  }}
                />
              ) : (
                <div className="absolute inset-0 shimmer bg-slate-800/40" />
              )}
              <div className="absolute inset-0 bg-gradient-to-b from-slate-950/40 via-slate-950/65 to-slate-950" />
              <div className="relative space-y-6 px-5 py-6">
                {store ? (
                  <>
                    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                      <div className="w-full space-y-2">
                        <div className="flex items-center gap-2">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                            Store
                          </p>
                          {isOwnerView ? (
                            <span className="rounded-full border border-sky-400/20 bg-sky-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-100">
                              Owner View
                            </span>
                          ) : null}
                          {isPreviewMode && isOwnedByCurrentUser ? (
                            <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-100">
                              Customer Preview
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-start justify-between gap-3">
                          <h1 className="text-2xl font-bold leading-tight text-white">
                            {store.store_name}
                          </h1>
                          {store.verified && (
                            <span className="whitespace-nowrap rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200">
                              Verified
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-200">
                          <span className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-amber-200">
                            ⭐ {ratingText}
                          </span>
                          <span
                            className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${statusBadge}`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${isOpen ? "bg-emerald-400" : "bg-rose-400"}`}
                            />
                            {isOpen ? "Open now" : "Closed"}
                          </span>
                          <span className="text-slate-300">{deliveryTime}</span>
                        </div>
                        <p className="text-sm text-slate-300">
                          {store.category || "Local store"}
                        </p>
                        <p className="text-xs text-slate-400">
                          {store.address || "No address yet"}
                        </p>
                        {isOwnedByCurrentUser && !isPreviewMode ? (
                          <div className="pt-2">
                            <Button
                              type="button"
                              variant="secondary"
                              onClick={() => router.push(`/store/${store.id}?preview=1`)}
                              className="rounded-full px-4 py-2 text-sm"
                            >
                              Preview Store
                            </Button>
                          </div>
                        ) : null}
                      </div>
                      <ErrorBoundary
                        sectionName="store-actions"
                        title="Couldn’t load this section."
                        body="Try refreshing. Store details are still available."
                        fallbackClassName="md:min-w-[18rem]"
                        resetKey={`${store.id}:${isOwnerView}`}
                      >
                        <StoreActions
                          store={store}
                          isOwnerView={isOwnerView}
                          disableInteractions={isOwnerPreviewMode}
                        />
                      </ErrorBoundary>
                    </div>
                    {showHeaderImageGallery ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                              Store header images
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {isOwnerView
                                ? "Tap a header image to update it."
                                : "Store photos"}
                            </p>
                          </div>
                          {isOwnerView ? (
                            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white">
                              {isSavingImage ? "Saving..." : "Tap a photo to edit"}
                            </span>
                          ) : null}
                        </div>

                        <div
                          className={`grid gap-3 ${
                            headerTileCount >= 2 ? "grid-cols-2" : "grid-cols-1"
                          }`}
                        >
                          {storeHeaderImages.map((imageUrl, index) => (
                            <StoreHeaderImageTile
                              key={`${imageUrl}-${index}`}
                              imageUrl={imageUrl}
                              fallbackImage={FALLBACK_IMAGE}
                              label={`Header ${index + 1}`}
                              storeName={store.store_name}
                              editable={isOwnerView}
                              isSaving={isSavingImage}
                              size={headerTileCount === 1 ? "large" : "small"}
                              onEdit={
                                isOwnerView
                                  ? () =>
                                      beginImageSelection({
                                        kind: "store-header",
                                        index,
                                        title: `Store header image ${index + 1}`,
                                      })
                                  : undefined
                              }
                              onOpen={(selectedImageUrl) =>
                                setExpandedHeaderImage({
                                  imageUrl: selectedImageUrl,
                                  label: `Header ${index + 1}`,
                                  storeName: store.store_name,
                                })
                              }
                            />
                          ))}
                          {canAddHeaderImage ? (
                            <AddStoreHeaderImageTile
                              index={storeHeaderImages.length}
                              onClick={() =>
                                beginImageSelection({
                                  kind: "store-header",
                                  index: storeHeaderImages.length,
                                  title: `Store header image ${storeHeaderImages.length + 1}`,
                                })
                              }
                            />
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <StoreHeaderSkeleton />
                )}

                {isScrollHintVisible && store ? (
                  <div className="space-y-2">
                    <div className="flex justify-center">
                      <OnboardingHint className="text-center">
                        Scroll to view products
                      </OnboardingHint>
                    </div>
                  </div>
                ) : null}
              </div>
            </section>

            <section className="sticky top-0 z-10 -mx-5 mb-4 mt-6 border-b border-slate-800 bg-black/40 px-5 pb-4 pt-6 backdrop-blur-xl">
              <div className="flex min-h-12 items-center gap-2 rounded-2xl bg-slate-800/80 px-3 py-2 ring-1 ring-slate-700 transition-[background-color,border-color,box-shadow] duration-200 focus-within:bg-slate-800 focus-within:ring-2 focus-within:ring-blue-500/40 focus-within:shadow-[0_0_20px_rgba(59,130,246,0.25)]">
                <TextField
                  id="store-search"
                  label="Search this store"
                  hideLabel
                  value={searchTerm}
                  onChange={setSearchTerm}
                  disabled={!store}
                  placeholder="Search this store"
                  inputMode="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  containerClassName="w-full space-y-0"
                  shellClassName="gap-2 border-0 bg-transparent px-0 py-0 shadow-none focus-within:border-0 focus-within:bg-transparent focus-within:shadow-none"
                  inputClassName="w-full bg-transparent text-base text-slate-100 placeholder:text-slate-500 sm:text-sm"
                  icon={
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
                  }
                />
              </div>
              <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`flex-shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-[background-color,border-color,color,box-shadow] duration-200 ${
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

            <ErrorBoundary
              sectionName="store-catalog"
              title="Couldn’t load this section."
              body="Try refreshing. The store page is still available."
              fallbackClassName="mt-6"
              resetKey={`${store?.id || "store"}:${searchTerm}:${activeCategory}:${filteredPublicProducts.length}:${filteredOwnerProducts.length}`}
            >
              <StoreCatalogSections
                deletingProductId={deletingProductId}
                error={error}
                fetchStoreDetails={fetchStoreDetails}
                fetchStoreProducts={fetchStoreProducts}
                filteredOwnerProducts={filteredOwnerProducts}
                filteredPublicProducts={filteredPublicProducts}
                handleCheckAvailability={handleCheckAvailability}
                handleDeleteProduct={(productId) => {
                  void handleDeleteProduct(productId);
                }}
                isOwnerPreviewMode={isOwnerPreviewMode}
                isOwnerView={isOwnerView}
                ownerNotice={ownerNotice}
                productsLoading={productsLoading}
                router={router}
                searchTerm={searchTerm}
                store={store}
              />
            </ErrorBoundary>
          </>
        ) : null}
      </div>

      <ImageSourceSheet
        isOpen={Boolean(imageTarget)}
        title={imageTarget?.title || "Store header image"}
        onCamera={handleChooseCamera}
        onGallery={handleChooseGallery}
        canDelete={Boolean(
          imageTarget &&
            normalizeStoreHeaderImages(store?.header_images, store?.image_url)[imageTarget.index],
        )}
        onDelete={() => {
          void handleDeleteHeaderImage();
        }}
        onClose={() => setImageTarget(null)}
      />
      <StoreHeaderImageLightbox
        image={expandedHeaderImage}
        onClose={() => setExpandedHeaderImage(null)}
      />

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(event) => {
          void handleImageFile(event.target.files?.[0] ?? null);
        }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          void handleImageFile(event.target.files?.[0] ?? null);
        }}
      />
    </div>
  );
}

export default function StorePage() {
  if (isTestModeRouteDisabled("store-detail")) {
    return <TestModeDisabledPage pageLabel="Store" />;
  }

  return <StorePageContent />;
}

function StoreHeaderImageTile({
  imageUrl,
  fallbackImage,
  label,
  storeName,
  editable,
  isSaving = false,
  size = "small",
  onEdit,
  onOpen,
}: {
  imageUrl: string | null;
  fallbackImage: string;
  label: string;
  storeName: string;
  editable: boolean;
  isSaving?: boolean;
  size?: "small" | "large";
  onEdit?: () => void;
  onOpen: (imageUrl: string) => void;
}) {
  const normalizedImageUrl = normalizeHeaderImageValue(imageUrl);
  const hasImage = Boolean(normalizedImageUrl);
  const tileClassName =
    size === "large"
      ? "min-h-[15rem] md:min-h-[18rem]"
      : "min-h-[7.25rem] md:min-h-[8.6rem]";
  const shellClassName = `relative overflow-hidden rounded-2xl border border-slate-800/70 bg-slate-900/70 text-left shadow-lg shadow-black/30 ${tileClassName}`;

  const image = normalizedImageUrl || fallbackImage;
  const title = hasImage ? label : `${label} slot`;

  const content = (
    <>
      <img
        src={image}
        alt={`${storeName} ${title}`}
        className={`h-full w-full object-cover ${hasImage ? "" : "opacity-30"}`}
        loading="lazy"
        decoding="async"
      />
      {editable ? (
        <>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">
                {label}
              </p>
              <p className="mt-1 text-xs font-medium text-white">
                {hasImage ? "Store header image" : "Add a store header image"}
              </p>
            </div>
            {hasImage ? (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onEdit?.();
                }}
                className="pointer-events-auto rounded-full bg-black/75 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-black/85"
              >
                {isSaving ? "Saving..." : "Edit"}
              </button>
            ) : (
              <span className="rounded-full bg-black/75 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white">
                {isSaving ? "Saving..." : "Add"}
              </span>
            )}
          </div>
        </>
      ) : null}
      {!editable && !hasImage ? (
        <div className="pointer-events-none absolute inset-0 bg-black/35" />
      ) : null}
    </>
  );

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => {
        if (normalizedImageUrl) {
          onOpen(normalizedImageUrl);
          return;
        }

        onEdit?.();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") {
          return;
        }

        event.preventDefault();

        if (normalizedImageUrl) {
          onOpen(normalizedImageUrl);
          return;
        }

        onEdit?.();
      }}
      className={`${shellClassName} cursor-pointer transition hover:border-slate-600 active:scale-[0.99]`}
    >
      {content}
    </div>
  );
}

function StoreHeaderImageLightbox({
  image,
  onClose,
}: {
  image: ExpandedHeaderImage;
  onClose: () => void;
}) {
  if (!image) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 px-4 py-6 backdrop-blur-sm animate-[fadeIn_0.18s_ease-out]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${image.storeName} ${image.label}`}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close image preview"
        className="absolute right-4 top-4 rounded-full border border-white/10 bg-white/10 px-3 py-2 text-sm font-semibold text-white transition hover:bg-white/15 active:scale-[0.98]"
      >
        Close
      </button>
      <button
        type="button"
        onClick={onClose}
        className="max-h-full max-w-5xl overflow-hidden rounded-[28px] border border-white/10 bg-slate-950/85 shadow-[0_30px_90px_rgba(0,0,0,0.55)] transition-transform duration-200 ease-out animate-[fadeIn_0.2s_ease-out]"
      >
        <img
          src={image.imageUrl}
          alt={`${image.storeName} ${image.label}`}
          className="max-h-[82vh] w-auto max-w-full object-contain"
        />
      </button>
    </div>
  );
}

function AddStoreHeaderImageTile({
  index,
  onClick,
}: {
  index: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[7.25rem] items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-4 py-4 text-center text-white transition hover:border-white/25 hover:bg-white/[0.06] active:scale-[0.99] md:min-h-[8.6rem]"
    >
      <div>
        <p className="text-xl font-semibold">+</p>
        <p className="mt-1 text-xs font-semibold uppercase tracking-[0.18em] text-slate-300">
          Header {index + 1}
        </p>
        <p className="mt-1 text-sm text-slate-200">Add store photo</p>
      </div>
    </button>
  );
}

function StoreHeaderSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="w-full space-y-3">
          <div className="shimmer h-3 w-16 rounded bg-slate-700/60" />
          <div className="shimmer h-8 w-56 rounded bg-slate-700/70" />
          <div className="flex flex-wrap gap-3">
            <div className="shimmer h-7 w-20 rounded-full bg-slate-700/60" />
            <div className="shimmer h-7 w-24 rounded-full bg-slate-700/60" />
            <div className="shimmer h-7 w-28 rounded-full bg-slate-700/50" />
          </div>
          <div className="shimmer h-4 w-32 rounded bg-slate-700/60" />
          <div className="shimmer h-3 w-48 rounded bg-slate-700/50" />
        </div>
        <div className="flex gap-2">
          <div className="shimmer h-11 w-28 rounded-2xl bg-slate-700/60" />
          <div className="shimmer h-11 w-28 rounded-2xl bg-slate-700/60" />
        </div>
      </div>

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
        <div className="shimmer min-h-[8.6rem] rounded-2xl bg-slate-800/55" />
        <div className="shimmer min-h-[8.6rem] rounded-2xl bg-slate-800/45" />
      </div>
    </div>
  );
}

function StoreDetailsSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="rounded-2xl border border-slate-800 bg-slate-900/50 px-4 py-4"
        >
          <div className="shimmer h-3 w-20 rounded bg-slate-700/60" />
          <div className="mt-3 shimmer h-4 w-48 rounded bg-slate-700/50" />
        </div>
      ))}
    </div>
  );
}

function ProductSkeletonList() {
  return (
    <div className="space-y-4">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="rounded-2xl border border-slate-700 bg-slate-800/70 p-5"
        >
          <div className="flex gap-3">
            <div className="shimmer h-20 w-20 rounded-xl bg-slate-700/70" />
            <div className="flex-1 space-y-2">
              <div className="shimmer h-4 w-40 rounded bg-slate-700/70" />
              <div className="shimmer h-3 w-24 rounded bg-slate-700/60" />
              <div className="shimmer h-3 w-full rounded bg-slate-700/50" />
            </div>
          </div>
        </div>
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
    <div className="py-6 text-center">
      <p className="text-sm text-slate-300">
        {message || APP_MESSAGES.genericError}
      </p>
      <Button
        type="button"
        onClick={onRetry}
        fullWidth
        className="mt-5"
      >
        Retry
      </Button>
    </div>
  );
}

function EmptyState({ query }: { query: string }) {
  return (
    <EmptyStateCard
      title={query ? APP_MESSAGES.noSearchProductsTitle : APP_MESSAGES.noProductsTitle}
      body={query ? APP_MESSAGES.noSearchProductsBody : APP_MESSAGES.noProductsBody}
    />
  );
}
