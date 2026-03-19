import { memo } from "react";
import type { StoreData } from "../types";
import Stat from "./Stat";
import Dot from "./Dot";

const StoreHeader = memo(function StoreHeader({ store }: { store: StoreData }) {
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold leading-tight text-slate-100">{store.store_name}</h1>
          <p className="text-sm text-slate-400">{store.category || "Local store"}</p>
        </div>
        {store.verified && (
          <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            Verified
          </span>
        )}
      </div>
      <div className="flex items-center gap-3 text-sm text-slate-300">
        <Stat text="4.3" accent />
        <Dot />
        <span>463 reviews</span>
        <Dot />
        <span>₦10,000 avg. order</span>
      </div>
    </div>
  );
});

export default StoreHeader;
