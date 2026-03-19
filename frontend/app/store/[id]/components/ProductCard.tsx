import { memo } from "react";
import type { ProductRow } from "../types";

type Props = {
  item: ProductRow;
  fallbackImage: string;
  onAdd?: () => void;
};

const ProductCard = memo(function ProductCard({ item, fallbackImage, onAdd }: Props) {
  const price =
    typeof item.price === "number" ? `₦${item.price.toLocaleString()}` : "—";
  const qty =
    typeof item.stock_quantity === "number" ? item.stock_quantity : null;

  let stockText = "Stock unavailable";
  if (qty !== null) {
    if (qty <= 0) stockText = "Out of stock";
    else if (qty <= 3) stockText = `Low stock • ${qty}`;
    else stockText = `In stock • ${qty}`;
  }

  return (
    <div className="group relative flex gap-3 rounded-2xl border border-slate-700 bg-slate-800/70 p-3 shadow-sm transition duration-200 ease-out hover:translate-y-[-1px] hover:shadow-lg hover:shadow-slate-900/40 active:scale-[0.99]">
      <div className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-xl bg-slate-700">
        <img
          src={item.image_url || fallbackImage}
          alt={item.product_name}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-100">
              {item.product_name}
            </p>
            <p className="text-xs text-slate-400">
              {item.variant_name || "Standard"}
            </p>
          </div>
          <span className="text-sm font-bold text-slate-100">{price}</span>
        </div>
        <p className="mt-2 text-xs text-slate-400">{stockText}</p>
      </div>
      {onAdd ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAdd();
          }}
          className="absolute bottom-3 right-3 rounded-full bg-blue-500 px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-blue-600/40 transition hover:bg-blue-400 active:scale-95"
        >
          Add
        </button>
      ) : null}
    </div>
  );
});

export default ProductCard;
