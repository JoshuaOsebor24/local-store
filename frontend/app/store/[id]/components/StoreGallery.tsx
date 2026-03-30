import { memo } from "react";
import type { ProductWithVariants } from "../types";

type Props = {
  featured: ProductWithVariants[];
  fallbackImage: string;
};

const tileClassName =
  "overflow-hidden rounded-2xl border border-slate-800/70 bg-slate-900/70 shadow-lg shadow-black/30";

const StoreGallery = memo(function StoreGallery({
  featured,
  fallbackImage,
}: Props) {
  const renderTile = (
    item: ProductWithVariants | undefined,
    className?: string,
  ) => {
    if (!item) {
      return (
        <div className="flex h-full min-h-32 items-center justify-center bg-[linear-gradient(180deg,rgba(15,23,42,0.92)_0%,rgba(15,23,42,0.82)_100%)] px-4 text-center text-xs font-medium text-slate-500">
          Product images appear here after you add them.
        </div>
      );
    }

    return (
      <img
        src={item.image_url || fallbackImage}
        alt={item.product_name || "Gallery"}
        className={`h-full w-full object-cover ${className || ""}`}
        loading="lazy"
      />
    );
  };

  return (
    <section className="grid gap-3 sm:grid-cols-3">
      <div className={`${tileClassName} min-h-44 sm:col-span-2 sm:min-h-[18rem]`}>
        {renderTile(featured[0])}
      </div>
      <div className="grid gap-3 sm:grid-rows-2">
        {[featured[1], featured[2]].map((item, idx) => (
          <div
            key={item?.product_id ?? idx}
            className={`${tileClassName} min-h-32 sm:min-h-[8.65rem]`}
          >
            {renderTile(item)}
          </div>
        ))}
      </div>
    </section>
  );
});

export default StoreGallery;
