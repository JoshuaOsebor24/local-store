"use client";

import type { ProductWithVariants } from "../types";

type Props = {
  product: ProductWithVariants;
  fallbackImage: string;
  deleting?: boolean;
  onEdit: () => void;
  onDelete: () => void;
};

function formatCurrency(value: number | string | null) {
  if (value === null || value === undefined) {
    return "—";
  }

  const numericValue =
    typeof value === "number" ? value : Number.parseFloat(String(value));

  if (!Number.isFinite(numericValue)) {
    return "—";
  }

  return `₦${numericValue.toLocaleString()}`;
}

export default function OwnerProductCard({
  product,
  fallbackImage,
  deleting = false,
  onEdit,
  onDelete,
}: Props) {
  const displayVariants =
    product.variants.length > 0
      ? product.variants
      : [
          {
            variant_id: null,
            variant_name: null,
            price: null,
            stock_quantity: null,
            in_stock: null,
          },
        ];

  return (
    <article className="rounded-[28px] border border-slate-800 bg-slate-900/80 p-4 shadow-[0_24px_60px_rgba(0,0,0,0.42)]">
      <div className="flex items-start gap-4">
        <div className="h-24 w-24 flex-shrink-0 overflow-hidden rounded-2xl bg-slate-800">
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
              <h3 className="truncate text-base font-semibold text-white">
                {product.product_name}
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                {product.category || "General"}
              </p>
            </div>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-semibold text-slate-300">
              {product.variants.length > 1 ? `${product.variants.length} variants` : "Single price"}
            </span>
          </div>

          {product.description ? (
            <p className="mt-2 line-clamp-3 text-sm text-slate-300">
              {product.description}
            </p>
          ) : (
            <p className="mt-2 text-sm text-slate-500">
              No product description yet.
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 space-y-2">
        {displayVariants.map((variant, index) => (
          <div
            key={`${product.product_id}-${variant.variant_id ?? index}`}
            className="flex items-center justify-between rounded-2xl border border-white/8 bg-slate-950/55 px-4 py-3"
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                {product.product_name}
              </p>
              <p className="mt-1 text-sm font-medium text-white">
                {variant.variant_name || "Base price"}
              </p>
            </div>
            <span className="text-sm font-semibold text-sky-200">
              {formatCurrency(variant.price)}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onEdit}
          className="w-full rounded-xl bg-white py-3 text-sm font-medium text-slate-950 transition hover:bg-slate-200 active:scale-[0.99]"
        >
          Edit Product
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={deleting}
          className="w-full rounded-xl border border-rose-400/25 bg-rose-400/10 py-3 text-sm font-medium text-rose-100 transition hover:border-rose-300/40 hover:bg-rose-400/15 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {deleting ? "Deleting..." : "Delete Product"}
        </button>
      </div>
    </article>
  );
}
