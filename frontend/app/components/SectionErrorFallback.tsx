"use client";

import EmptyState from "./EmptyState";

export default function SectionErrorFallback({
  body = "Try refreshing.",
  className,
  title = "Couldn't load this section.",
}: {
  body?: string;
  className?: string;
  title?: string;
}) {
  return (
    <div
      className={[
        "rounded-2xl border border-white/10 bg-white/5 p-4 shadow-[0_20px_40px_rgba(0,0,0,0.18)]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <EmptyState title={title} body={body} className="py-6" />
    </div>
  );
}
