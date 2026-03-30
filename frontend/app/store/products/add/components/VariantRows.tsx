"use client";

export type VariantDraft = {
  id: string;
  variantName: string;
  price: string;
  quantity: string;
};

type VariantRowsProps = {
  disabled?: boolean;
  variants: VariantDraft[];
  onAdd: () => void;
  onChange: (
    id: string,
    field: "variantName" | "price" | "quantity",
    value: string,
  ) => void;
  onRemove: (id: string) => void;
};

export default function VariantRows({
  disabled = false,
  variants,
  onAdd,
  onChange,
  onRemove,
}: VariantRowsProps) {
  return (
    <section className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Variants</h2>
          <p className="mt-1 text-xs text-slate-400">
            Add sizes or pack options if needed.
          </p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          disabled={disabled}
          className="rounded-full border border-sky-400/30 bg-sky-400/10 px-3 py-2 text-xs font-semibold text-sky-200 transition hover:border-sky-300/50 hover:bg-sky-400/15 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Add Variant
        </button>
      </div>

      {variants.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-slate-950/40 px-4 py-5 text-sm text-slate-400">
          No variants yet. Use the main price or add options here.
        </div>
      ) : (
        <div className="space-y-3">
          {variants.map((variant, index) => (
            <div
              key={variant.id}
              className="rounded-2xl border border-white/10 bg-slate-950/50 p-3 transition duration-200"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                  Variant {index + 1}
                </p>
                <button
                  type="button"
                  onClick={() => onRemove(variant.id)}
                  disabled={disabled}
                  className="rounded-full border border-rose-400/25 bg-rose-400/10 px-3 py-1.5 text-[11px] font-semibold text-rose-200 transition hover:border-rose-300/40 hover:bg-rose-400/15 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Remove
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-[1.3fr_1fr_1fr]">
                <label className="space-y-2">
                  <span className="text-xs font-medium text-slate-300">
                    Variant name
                  </span>
                  <input
                    type="text"
                    value={variant.variantName}
                    onChange={(event) =>
                      onChange(variant.id, "variantName", event.target.value)
                    }
                    disabled={disabled}
                    placeholder="Small, Big, Family pack"
                    className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400/40 focus:ring-2 focus:ring-sky-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                  />
                </label>

                <label className="space-y-2">
                  <span className="text-xs font-medium text-slate-300">
                    Price
                  </span>
                  <div className="flex items-center rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 transition focus-within:border-sky-400/40 focus-within:ring-2 focus-within:ring-sky-400/20">
                    <span className="mr-2 text-sm font-semibold text-slate-400">
                      ₦
                    </span>
                    <input
                      type="text"
                      value={variant.price}
                      onChange={(event) =>
                        onChange(variant.id, "price", event.target.value)
                      }
                      disabled={disabled}
                      inputMode="decimal"
                      placeholder="800"
                      className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500 disabled:cursor-not-allowed"
                    />
                  </div>
                </label>

                <label className="space-y-2">
                  <span className="text-xs font-medium text-slate-300">
                    Quantity
                  </span>
                  <input
                    type="text"
                    value={variant.quantity}
                    onChange={(event) =>
                      onChange(variant.id, "quantity", event.target.value)
                    }
                    disabled={disabled}
                    inputMode="numeric"
                    placeholder="12"
                    className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400/40 focus:ring-2 focus:ring-sky-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
