"use client";

import type { ReactNode } from "react";

export default function InlineNotice({
  className,
  children,
  tone = "error",
}: {
  className?: string;
  children: ReactNode;
  tone?: "error" | "success";
}) {
  return (
    <div
      className={[
        "mt-3 rounded-xl border p-3 text-sm",
        tone === "success"
          ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-100"
          : "border-red-500/20 bg-red-500/10 text-red-300",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </div>
  );
}
