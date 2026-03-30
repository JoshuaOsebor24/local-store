"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import BackButton from "../../../components/BackButton";
import { getApiBase, requestJsonApiWithFallback } from "../../../lib/apiBase";
import { optimizeImageFile } from "../../../lib/imageUpload";
import { fetchOwnerStores, type OwnerStore } from "../../../lib/ownerStore";
import {
  isTestModeRouteDisabled,
  TestModeDisabledPage,
} from "../../../lib/testMode";
import type { ProductWithVariants } from "../../[id]/types";
import VariantRows, {
  type VariantDraft,
} from "./components/VariantRows";

type SaveMode = "edit-next" | "start-new" | "update";

type Notice =
  | {
      type: "success" | "error";
      message: string;
    }
  | null;

type LastAddedProduct = {
  storeId: string;
  productName: string;
  price: string;
  category: string;
  description: string;
  imageUrl: string;
  variants: VariantDraft[];
};

const LAST_CATEGORY_KEY = "neara:last-product-category";
const LAST_STORE_KEY = "neara:last-product-store-id";

const CATEGORY_OPTIONS = [
  { value: "", label: "No category" },
  { value: "Groceries", label: "Groceries" },
  { value: "Drinks", label: "Drinks" },
  { value: "Snacks", label: "Snacks" },
  { value: "Fresh Food", label: "Fresh Food" },
  { value: "Bakery", label: "Bakery" },
  { value: "Household", label: "Household" },
  { value: "Toiletries", label: "Toiletries" },
  { value: "Electronics", label: "Electronics" },
  { value: "Phone Accessories", label: "Phone Accessories" },
];

function createVariantId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `variant-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function parsePrice(value: string) {
  const normalized = value.replaceAll(",", "").trim();

  if (!normalized) {
    return null;
  }

  const numericValue = Number(normalized);

  if (!Number.isFinite(numericValue) || numericValue < 0) {
    return null;
  }

  return Number(numericValue.toFixed(2));
}

function parseQuantity(value: string) {
  const normalized = value.trim();

  if (!normalized) {
    return null;
  }

  const numericValue = Number.parseInt(normalized, 10);

  if (!Number.isInteger(numericValue) || numericValue < 0) {
    return null;
  }

  return numericValue;
}

function cloneVariants(variants: VariantDraft[]) {
  return variants.map((variant) => ({
    id: createVariantId(),
    variantName: variant.variantName,
    price: variant.price,
    quantity: variant.quantity,
  }));
}

function AddProductPageContent() {
  const router = useRouter();
  const apiBase = getApiBase();
  const searchParams = useSearchParams();
  const preferredStoreId = searchParams.get("store") || "";
  const editingProductId = searchParams.get("product") || "";
  const isEditing = Boolean(editingProductId);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const loadedProductKeyRef = useRef<string>("");

  const [stores, setStores] = useState<OwnerStore[]>([]);
  const [storesLoading, setStoresLoading] = useState(true);
  const [storesError, setStoresError] = useState("");

  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [productName, setProductName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [variants, setVariants] = useState<VariantDraft[]>([]);

  const [notice, setNotice] = useState<Notice>(null);
  const [submitMode, setSubmitMode] = useState<SaveMode | null>(null);
  const [lastAddedProduct, setLastAddedProduct] =
    useState<LastAddedProduct | null>(null);
  const [isLoadingProduct, setIsLoadingProduct] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  useEffect(() => {
    const storedCategory =
      typeof window !== "undefined"
        ? window.localStorage.getItem(LAST_CATEGORY_KEY) || ""
        : "";
    const storedStoreId =
      typeof window !== "undefined"
        ? window.localStorage.getItem(LAST_STORE_KEY) || ""
        : "";

    if (
      storedCategory &&
      CATEGORY_OPTIONS.some((option) => option.value === storedCategory)
    ) {
      setCategory(storedCategory);
    }

    let cancelled = false;
    const controller = new AbortController();

    const loadStores = async () => {
      const token = window.localStorage.getItem("token");

      if (!token) {
        if (!cancelled) {
          setStoresError("Log in to start adding products.");
          setStoresLoading(false);
        }
        return;
      }

      try {
        const result = await fetchOwnerStores({
          apiBase,
          signal: controller.signal,
          token,
        });
        const nextStores = result.stores;

        if (cancelled) {
          return;
        }

        setStores(nextStores);
        setSelectedStoreId((current) => {
          if (current) {
            return current;
          }

          const preferredStore = nextStores.find(
            (store) =>
              String(store.id) === preferredStoreId ||
              String(store.id) === storedStoreId,
          );

          return preferredStore
            ? String(preferredStore.id)
            : String(nextStores[0]?.id ?? "");
        });
        setStoresError(
          nextStores.length === 0
            ? "You need at least one store before adding products."
            : "",
        );
        setStoresLoading(false);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        console.error("Add product store load error", error);

        if (!cancelled) {
          setStoresError("We could not load your stores right now.");
          setStoresLoading(false);
        }
      }
    };

    loadStores();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [apiBase, preferredStoreId]);

  useEffect(() => {
    if (!isEditing || !selectedStoreId) {
      return;
    }

    const loadedKey = `${selectedStoreId}:${editingProductId}`;
    if (loadedProductKeyRef.current === loadedKey) {
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const loadProduct = async () => {
      setIsLoadingProduct(true);
      setNotice(null);

      try {
        const {
          payload: data,
          response,
        } = await requestJsonApiWithFallback<{
          message?: string;
          products?: ProductWithVariants[];
        }>(`/stores/${selectedStoreId}/full`, {
          apiBase,
          logLabel: `load add-product editor ${selectedStoreId}`,
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(data?.message || "Could not load the product to edit.");
        }

        const products = Array.isArray(data?.products)
          ? (data.products as ProductWithVariants[])
          : [];
        const product = products.find(
          (item) => String(item.product_id) === editingProductId,
        );

        if (!product) {
          throw new Error("This product could not be found for editing.");
        }

        if (cancelled) {
          return;
        }

        const defaultVariant =
          product.variants.length === 1 && product.variants[0]?.variant_name == null
            ? product.variants[0]
            : null;

        setProductName(product.product_name || "");
        setCategory(product.category || "");
        setDescription(product.description || "");
        setImageUrl(product.image_url || "");
        setPrice(
          defaultVariant
            ? String(defaultVariant.price ?? "")
            : String(product.variants[0]?.price ?? ""),
        );
        setVariants(
          defaultVariant
            ? []
            : product.variants.map((variant) => ({
                id: createVariantId(),
                variantName: variant.variant_name || "",
                price: String(variant.price ?? ""),
                quantity: String(variant.stock_quantity ?? 0),
              })),
        );
        loadedProductKeyRef.current = loadedKey;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        console.error("Add product edit load failed", error);
        if (!cancelled) {
          setNotice({
            type: "error",
            message:
              error instanceof Error
                ? error.message
                : "Could not load the product to edit.",
          });
        }
      } finally {
        if (!cancelled) {
          setIsLoadingProduct(false);
        }
      }
    };

    loadProduct();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [apiBase, editingProductId, isEditing, selectedStoreId]);

  const selectedStore = useMemo(
    () => stores.find((store) => String(store.id) === selectedStoreId) ?? null,
    [selectedStoreId, stores],
  );

  const canDuplicate = Boolean(lastAddedProduct) && !isEditing;
  const isSubmitting = submitMode !== null;

  const handleVariantAdd = () => {
    setVariants((current) => [
      ...current,
      {
        id: createVariantId(),
        variantName: "",
        price: price.trim(),
        quantity: "1",
      },
    ]);
  };

  const handleVariantChange = (
    id: string,
    field: "variantName" | "price" | "quantity",
    value: string,
  ) => {
    setVariants((current) =>
      current.map((variant) =>
        variant.id === id ? { ...variant, [field]: value } : variant,
      ),
    );
  };

  const handleVariantRemove = (id: string) => {
    setVariants((current) => current.filter((variant) => variant.id !== id));
  };

  const handleDuplicateLastProduct = () => {
    if (!lastAddedProduct) {
      return;
    }

    setSelectedStoreId(lastAddedProduct.storeId);
    setProductName(lastAddedProduct.productName);
    setPrice(lastAddedProduct.price);
    setCategory(lastAddedProduct.category);
    setDescription(lastAddedProduct.description);
    setImageUrl(lastAddedProduct.imageUrl);
    setVariants(cloneVariants(lastAddedProduct.variants));
    setNotice(null);
  };

  const handleImageFile = async (file: File | null) => {
    if (!file) {
      return;
    }

    setIsUploadingImage(true);

    try {
      const optimizedImage = await optimizeImageFile(file, {
        maxDimension: 1200,
        quality: 0.84,
      });
      setImageUrl(optimizedImage);
    } catch (error) {
      console.error("Product image upload failed", error);
      setNotice({
        type: "error",
        message: "Could not prepare that image. Try another one.",
      });
    } finally {
      setIsUploadingImage(false);
      if (cameraInputRef.current) {
        cameraInputRef.current.value = "";
      }
      if (galleryInputRef.current) {
        galleryInputRef.current.value = "";
      }
    }
  };

  const handleSubmit = async (mode: SaveMode) => {
    setNotice(null);

    const token = window.localStorage.getItem("token");

    if (!token) {
      setNotice({
        type: "error",
        message: "Log in again before adding products.",
      });
      return;
    }

    if (!selectedStoreId) {
      setNotice({
        type: "error",
        message: "Choose the store you want to add this product to.",
      });
      return;
    }

    const trimmedProductName = productName.trim();
    const parsedBasePrice = parsePrice(price);

    if (!trimmedProductName) {
      setNotice({
        type: "error",
        message: "Product name is required.",
      });
      return;
    }

    const sanitizedVariants: Array<{
      variant_name: string;
      price: number;
      stock_quantity: number;
    }> = [];

    for (const [index, variant] of variants.entries()) {
      const trimmedVariantName = variant.variantName.trim();
      const parsedVariantPrice = parsePrice(variant.price);
      const parsedVariantQuantity = parseQuantity(variant.quantity);
      const isBlank =
        !trimmedVariantName && !variant.price.trim() && !variant.quantity.trim();

      if (isBlank) {
        continue;
      }

      if (!trimmedVariantName) {
        setNotice({
          type: "error",
          message: `Variant ${index + 1} needs a name.`,
        });
        return;
      }

      if (parsedVariantPrice === null) {
        setNotice({
          type: "error",
          message: `Variant ${index + 1} needs a valid price.`,
        });
        return;
      }

      if (variant.quantity.trim() && parsedVariantQuantity === null) {
        setNotice({
          type: "error",
          message: `Variant ${index + 1} needs a valid quantity.`,
        });
        return;
      }

      sanitizedVariants.push({
        variant_name: trimmedVariantName,
        price: parsedVariantPrice,
        stock_quantity: parsedVariantQuantity ?? 0,
      });
    }

    if (sanitizedVariants.length === 0 && parsedBasePrice === null) {
      setNotice({
        type: "error",
        message: "Enter a valid price.",
      });
      return;
    }

    const payload = {
      store_id: Number(selectedStoreId),
      product_name: trimmedProductName,
      price: parsedBasePrice,
      category: category || null,
      description: description.trim() || null,
      image_url: imageUrl || null,
      variants: sanitizedVariants,
    };

    setSubmitMode(mode);

    try {
      const method = isEditing ? "PUT" : "POST";

      const {
        payload: data,
        response,
      } = await requestJsonApiWithFallback<{ message?: string }>(
        isEditing ? `/products/${editingProductId}` : "/products",
        {
          apiBase,
          body: JSON.stringify(payload),
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          logLabel: isEditing ? `update product ${editingProductId}` : "create product",
          method,
        },
      );

      if (!response.ok) {
        const message = data?.message || "We could not save that product.";
        console.error("Save product request failed", {
          status: response.status,
          statusText: response.statusText,
          body: data,
          payload,
          editingProductId,
        });
        setNotice({
          type: "error",
          message,
        });
        return;
      }

      if (typeof window !== "undefined") {
        if (category) {
          window.localStorage.setItem(LAST_CATEGORY_KEY, category);
        } else {
          window.localStorage.removeItem(LAST_CATEGORY_KEY);
        }
        window.localStorage.setItem(LAST_STORE_KEY, selectedStoreId);
      }

      if (isEditing) {
        router.push(`/store/${selectedStoreId}`);
        return;
      }

      const savedSnapshot = {
        storeId: selectedStoreId,
        productName: trimmedProductName,
        price: price.trim(),
        category,
        description,
        imageUrl,
        variants: cloneVariants(variants),
      };

      setLastAddedProduct(savedSnapshot);

      if (mode === "start-new") {
        setProductName("");
        setPrice("");
        setCategory("");
        setDescription("");
        setImageUrl("");
        setVariants([]);
        setNotice({
          type: "success",
          message: "Added. Start the next one.",
        });
      } else {
        setNotice({
          type: "success",
          message: "Added. Edit the next one.",
        });
      }
    } catch (error) {
      console.error("Save product request error", error);
      setNotice({
        type: "error",
        message:
          error instanceof Error ? error.message : "Network error. Please try again.",
      });
    } finally {
      setSubmitMode(null);
    }
  };

  return (
    <main className="min-h-[100svh] bg-[radial-gradient(circle_at_top,_rgba(14,165,233,0.2),_transparent_30%),linear-gradient(180deg,_#020617_0%,_#0f172a_42%,_#020617_100%)] text-white">
      <div className="mx-auto flex min-h-[100svh] w-full max-w-xl flex-col px-4 pb-10 pt-6">
        <header className="mb-6 flex items-center justify-between gap-3">
          <BackButton
            fallbackHref={selectedStoreId ? `/store/${selectedStoreId}` : "/profile"}
            className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98]"
          >
            ← Back
          </BackButton>
          <h1 className="text-base font-semibold tracking-tight text-white">
            {isEditing ? "Edit Product" : "Add Product"}
          </h1>
          <div className="w-[78px]" />
        </header>

        {isEditing ? (
          <section className="mb-4 rounded-2xl border border-sky-400/20 bg-sky-400/10 p-4 shadow-[0_20px_60px_rgba(2,6,23,0.45)] backdrop-blur">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-100">
              Editing Product
            </p>
            <p className="mt-2 text-sm text-slate-100">
              Update the product details, image, and variants, then save
              to return to your store.
            </p>
          </section>
        ) : (
          <section className="mb-4 rounded-2xl border border-white/10 bg-white/5 p-4 shadow-[0_20px_60px_rgba(2,6,23,0.45)] backdrop-blur">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                  Quick Repeat
                </p>
                <p className="mt-2 text-sm text-slate-200">
                  Reuse the last product and only edit what changed.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDuplicateLastProduct}
                disabled={!canDuplicate || isSubmitting}
                className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-4 py-2 text-xs font-semibold text-emerald-200 transition hover:border-emerald-300/40 hover:bg-emerald-400/15 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Use Last Product
              </button>
            </div>
            {lastAddedProduct ? (
              <p className="mt-3 text-xs text-slate-400">
                Last added: {lastAddedProduct.productName}
              </p>
            ) : (
              <p className="mt-3 text-xs text-slate-500">
                Your last saved product shows here.
              </p>
            )}
          </section>
        )}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void handleSubmit(isEditing ? "update" : "edit-next");
          }}
          className="overflow-hidden rounded-[28px] border border-white/10 bg-slate-900/70 shadow-[0_30px_80px_rgba(2,6,23,0.55)] backdrop-blur-xl"
        >
          <div className="border-b border-white/10 px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
              Details
            </p>
            <p className="mt-2 text-sm text-slate-300">
              {isEditing
                ? "Update the product and save."
                : "Name it, price it, save it."}
            </p>
          </div>

          <div className="space-y-6 px-5 py-5">
            {storesLoading || isLoadingProduct ? (
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
                {isLoadingProduct ? "Loading product..." : "Loading stores..."}
              </div>
            ) : null}

            {storesError ? (
              <div className="rounded-2xl border border-amber-400/20 bg-amber-400/10 p-4 text-sm text-amber-100">
                <p>{storesError}</p>
                {stores.length === 0 ? (
                  <Link
                    href="/signup"
                    className="mt-3 inline-flex rounded-full border border-white/10 bg-white/8 px-4 py-2 text-xs font-semibold text-white transition hover:border-white/20 hover:bg-white/12"
                  >
                    Create a store
                  </Link>
                ) : null}
              </div>
            ) : null}

            {notice ? (
              <div
                className={`rounded-2xl border px-4 py-3 text-sm ${
                  notice.type === "success"
                    ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-100"
                    : "border-rose-400/20 bg-rose-400/10 text-rose-100"
                }`}
              >
                {notice.message}
              </div>
            ) : null}

            <div className="space-y-4">
              {stores.length > 1 ? (
                <label className="space-y-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                    Store
                  </span>
                  <select
                    value={selectedStoreId}
                    onChange={(event) => setSelectedStoreId(event.target.value)}
                    disabled={isSubmitting || storesLoading || isEditing}
                    className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition focus:border-sky-400/40 focus:ring-2 focus:ring-sky-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="">Select store</option>
                    {stores.map((store) => (
                      <option key={store.id} value={store.id}>
                        {store.store_name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : selectedStore ? (
                <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                    Store
                  </p>
                  <p className="mt-2 text-sm font-semibold text-white">
                    {selectedStore.store_name}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {selectedStore.category || selectedStore.address || "Ready to add products"}
                  </p>
                </div>
              ) : null}

              <label className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                  Product Name
                </span>
                <input
                  type="text"
                  value={productName}
                  onChange={(event) => setProductName(event.target.value)}
                  disabled={isSubmitting || storesLoading}
                  placeholder="Golden Morn Cereal"
                  autoFocus
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-base text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400/40 focus:ring-2 focus:ring-sky-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                />
              </label>

              <label className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                  Price
                </span>
                <div className="flex items-center rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 transition focus-within:border-sky-400/40 focus-within:ring-2 focus-within:ring-sky-400/20">
                  <span className="mr-2 text-base font-semibold text-slate-400">
                    ₦
                  </span>
                  <input
                    type="text"
                    value={price}
                    onChange={(event) => setPrice(event.target.value)}
                    disabled={isSubmitting || storesLoading}
                    inputMode="decimal"
                    placeholder="2500"
                    className="w-full bg-transparent text-base text-white outline-none placeholder:text-slate-500 disabled:cursor-not-allowed"
                  />
                </div>
              </label>

              <p className="text-xs text-slate-500">
                Base price for simple products. Variants can override it.
              </p>

              <label className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                  Category
                </span>
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  disabled={isSubmitting || storesLoading}
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition focus:border-sky-400/40 focus:ring-2 focus:ring-sky-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {CATEGORY_OPTIONS.map((option) => (
                    <option key={option.label} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                  Description
                </span>
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  disabled={isSubmitting || storesLoading}
                  rows={4}
                  placeholder="Short description customers will see on your store page"
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400/40 focus:ring-2 focus:ring-sky-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                />
              </label>

              <section className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-white">Product image</h2>
                    <p className="mt-1 text-xs text-slate-400">
                      Optional. Helps the product stand out.
                    </p>
                  </div>
                  {imageUrl ? (
                    <button
                      type="button"
                      onClick={() => setImageUrl("")}
                      disabled={isSubmitting || isUploadingImage}
                      className="rounded-full border border-rose-400/25 bg-rose-400/10 px-3 py-1.5 text-[11px] font-semibold text-rose-200 transition hover:border-rose-300/40 hover:bg-rose-400/15 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Remove
                    </button>
                  ) : null}
                </div>

                <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950/60">
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt="Product preview"
                      className="h-48 w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-48 items-center justify-center text-sm text-slate-500">
                      {isUploadingImage ? "Preparing image..." : "No image selected"}
                    </div>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={isSubmitting || isUploadingImage}
                    className="rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-slate-200 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Take Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    disabled={isSubmitting || isUploadingImage}
                    className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Choose from Gallery
                  </button>
                </div>
              </section>
            </div>

            <VariantRows
              disabled={isSubmitting || storesLoading}
              variants={variants}
              onAdd={handleVariantAdd}
              onChange={handleVariantChange}
              onRemove={handleVariantRemove}
            />

            <div className="space-y-3">
              <button
                type="submit"
                disabled={isSubmitting || storesLoading || stores.length === 0}
                className="w-full rounded-2xl bg-white px-4 py-4 text-sm font-semibold text-slate-950 transition hover:bg-slate-200 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitMode === "edit-next" || submitMode === "update"
                  ? isEditing
                    ? "Saving Changes…"
                    : "Saving..."
                  : isEditing
                    ? "Save Changes"
                    : "Add & Edit Next"}
              </button>

              {!isEditing ? (
                <button
                  type="button"
                  onClick={() => {
                    void handleSubmit("start-new");
                  }}
                  disabled={isSubmitting || storesLoading || stores.length === 0}
                  className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-4 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitMode === "start-new" ? "Saving..." : "Add & Start New"}
                </button>
              ) : null}
            </div>
          </div>
        </form>
      </div>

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
    </main>
  );
}

export default function AddProductPage() {
  if (isTestModeRouteDisabled("store-products-add")) {
    return <TestModeDisabledPage pageLabel="Add Product" />;
  }

  return <AddProductPageContent />;
}
