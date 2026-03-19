import { memo } from "react";
import type { ProductRow } from "../types";

type Props = {
  featured: ProductRow[];
  fallbackImage: string;
};

const StoreGallery = memo(function StoreGallery({ featured, fallbackImage }: Props) {
  return (
    <section className="grid h-72 grid-cols-3 gap-3">
      <div className="col-span-2 overflow-hidden rounded-2xl bg-gray-100">
        <img
          src={featured[0]?.image_url || fallbackImage}
          alt={featured[0]?.product_name || "Gallery"}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>
      <div className="grid grid-rows-2 gap-3">
        {[featured[1], featured[2]].map((item, idx) => (
          <div key={item?.product_id ?? idx} className="overflow-hidden rounded-2xl bg-gray-100">
            <img
              src={item?.image_url || fallbackImage}
              alt={item?.product_name || "Gallery"}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </div>
        ))}
      </div>
    </section>
  );
});

export default StoreGallery;
