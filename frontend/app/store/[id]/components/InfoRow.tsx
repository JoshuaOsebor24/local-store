import { memo } from "react";
import React from "react";

type Props = {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: string;
};

const InfoRow = memo(function InfoRow({ label, value, hint, icon }: Props) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-slate-700 bg-slate-800/70 px-4 py-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-slate-200 shadow-sm">
        <svg
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            d={icon || "M12 4v16m8-8H4"}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
        <p className="text-sm font-semibold text-slate-100">{value}</p>
        {hint ? <p className="text-xs text-slate-400">{hint}</p> : null}
      </div>
    </div>
  );
});

export default InfoRow;
