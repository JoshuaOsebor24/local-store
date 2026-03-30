"use client";

import { memo, useEffect, useState } from "react";
import type { ProductRow, ProductWithVariants, VariantRow } from "../types";

type Props = {
  product: ProductWithVariants;
  fallbackImage: string;
  onCheckAvailability?: (item: ProductRow) => void;
  disableCheckAvailability?: boolean;
};

function normalizePrice(value: number | string | null) {
  if (value === null || value === undefined) {
    return null;
  }

  const numericValue =
    typeof value === "number" ? value : Number.parseFloat(String(value));

  return Number.isFinite(numericValue) ? numericValue : null;
}

function formatCurrency(value: number | null) {
  if (value === null) {
    return "—";
  }

  return `₦${value.toLocaleString()}`;
}

function buildPriceSummary(variants: VariantRow[]) {
  const prices = variants
    .map((variant) => normalizePrice(variant.price))
    .filter((value): value is number => value !== null);

  if (prices.length === 0) {
    return "—";
  }

  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);

  if (minPrice === maxPrice) {
    return formatCurrency(minPrice);
  }

  return `${formatCurrency(minPrice)} - ${formatCurrency(maxPrice)}`;
}

function normalizeVariantRows(product: ProductWithVariants) {
  if (product.variants.length > 0) {
    return product.variants;
  }

  return [
    {
      variant_id: null,
      variant_name: null,
      price: null,
      stock_quantity: null,
      in_stock: null,
    },
  ] satisfies VariantRow[];
}

const ProductCard = memo(function ProductCard({
  product,
  fallbackImage,
  onCheckAvailability,
  disableCheckAvailability = false,
}: Props) {
  const [showVariants, setShowVariants] = useState(false);
  const description = product.description?.trim() || "";
  const variants = normalizeVariantRows(product);
  const hasVariantChoices =
    variants.length > 1 || variants.some((variant) => Boolean(variant.variant_name));
  const priceSummary = buildPriceSummary(variants);
  const primaryVariant = variants[0] ?? null;

  useEffect(() => {
    if (hasVariantChoices) {
      setShowVariants(true);
    }
  }, [hasVariantChoices]);

  const createCartItem = (variant: VariantRow | null): ProductRow => ({
    product_id: product.product_id,
    product_name: product.product_name,
    description: product.description,
    image_url: product.image_url,
    variant_id: variant?.variant_id ?? null,
    variant_name: variant?.variant_name ?? null,
    price: normalizePrice(variant?.price ?? null),
    stock_quantity:
      typeof variant?.stock_quantity === "string"
        ? Number.parseInt(variant.stock_quantity, 10)
        : (variant?.stock_quantity ?? null),
    in_stock: variant?.in_stock ?? null,
    category: product.category,
  });

  return (
    <div className="group rounded-2xl border border-slate-700 bg-slate-800/70 p-5 shadow-[0_20px_50px_rgba(0,0,0,0.45)] transition duration-300 ease-out hover:translate-y-[-1px] hover:shadow-[0_25px_60px_rgba(59,130,246,0.25)] active:scale-[0.99]">
      <div className="flex gap-3">
        <div className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-xl bg-slate-700">
          <img
            src={product.image_url || fallbackImage}
            alt={product.product_name}
            className="h-full w-full object-cover"
            loading="lazy"
            decoding="async"
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-100">
                {product.product_name}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {hasVariantChoices
                  ? `${variants.length} variants available`
                  : primaryVariant?.variant_name || "Base price"}
              </p>
            </div>
            <span className="text-sm font-bold text-slate-100">{priceSummary}</span>
          </div>

          {description ? (
            <p className="mt-2 line-clamp-2 text-xs text-slate-500">{description}</p>
          ) : null}
        </div>
      </div>

      {hasVariantChoices ? (
        <div className="mt-4 space-y-3">
          <button
            type="button"
            onClick={() => setShowVariants((current) => !current)}
            className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-medium text-white transition hover:border-white/20 hover:bg-white/10 active:scale-95"
          >
            {showVariants ? "Hide variants" : "View variants"}
          </button>

          {showVariants ? (
            <div className="space-y-2">
              {variants.map((variant, index) => {
                const variantLabel = variant.variant_name || "Base price";
                const variantPrice = normalizePrice(variant.price);

                return (
                  <div
                    key={`${product.product_id}-${variant.variant_id ?? index}`}
                    className="flex items-center justify-between rounded-2xl border border-white/8 bg-slate-950/55 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">
                        {product.product_name}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">{variantLabel}</p>
                    </div>
                    <div className="ml-4 flex items-center gap-3">
                      <span className="text-sm font-semibold text-sky-200">
                        {formatCurrency(variantPrice)}
                      </span>
                      <div className="flex items-center gap-2">
                        {onCheckAvailability ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (!disableCheckAvailability) {
                                onCheckAvailability(createCartItem(variant));
                              }
                            }}
                            disabled={disableCheckAvailability}
                            className="rounded-xl border border-sky-400/20 bg-sky-400/10 px-4 py-3 text-sm font-medium text-sky-100 transition duration-200 hover:border-sky-300/40 hover:bg-sky-400/15 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            Check
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : onCheckAvailability ? (
        <div className="mt-5 flex flex-wrap gap-3">
          {onCheckAvailability ? (
            <button
              type="button"
              onClick={() => {
                if (!disableCheckAvailability) {
                  onCheckAvailability(createCartItem(primaryVariant));
                }
              }}
              disabled={disableCheckAvailability}
              className="w-full rounded-xl border border-sky-400/20 bg-sky-400/10 py-3 text-sm font-medium text-sky-100 transition duration-200 hover:border-sky-300/40 hover:bg-sky-400/15 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Check Availability
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
});

export default ProductCard;
