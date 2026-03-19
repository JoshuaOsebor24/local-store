import Link from "next/link";
import { memo, useMemo } from "react";
import type { StoreData } from "../types";

const buttonBase =
  "flex flex-shrink-0 items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold transition active:scale-95";

const StoreActions = memo(function StoreActions({ store }: { store: StoreData }) {
  const coordsAvailable = store.latitude && store.longitude;

  const directionHref = useMemo(() => {
    if (!coordsAvailable) return "#";
    const lat = store.latitude;
    const lng = store.longitude;
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  }, [coordsAvailable, store.latitude, store.longitude]);

  const showInMapHref =
    coordsAvailable && store.id ? `/?focusStore=${store.id}&sheet=full` : "#";

  return (
    <div className="flex flex-wrap gap-2 overflow-x-auto pb-1">
      <a
        href={directionHref}
        target="_blank"
        rel="noreferrer"
        className={`${buttonBase} bg-white text-slate-900 shadow-lg shadow-blue-500/20`}
      >
        Get directions
      </a>
      <Link
        href={showInMapHref}
        className={`${buttonBase} border border-blue-400/50 bg-blue-500/15 text-blue-100 shadow-lg shadow-blue-900/30`}
      >
        Show in map
      </Link>
      {store.phone_number ? (
        <a
          href={`tel:${store.phone_number}`}
          className={`${buttonBase} border border-blue-400/30 bg-slate-900/60 text-blue-100`}
        >
          Call
        </a>
      ) : null}
      <button
        className={`${buttonBase} border border-slate-700 bg-slate-800/70 text-slate-100`}
        type="button"
      >
        Save
      </button>
    </div>
  );
});

export default StoreActions;
