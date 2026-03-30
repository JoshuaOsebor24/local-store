"use client";

export default function EmptyState({
  body,
  className,
  title,
}: {
  body?: string;
  className?: string;
  title: string;
}) {
  return (
    <div className={["py-10 text-center", className].filter(Boolean).join(" ")}>
      <p className="text-sm text-slate-300">{title}</p>
      {body ? <p className="mt-2 text-sm text-slate-400">{body}</p> : null}
    </div>
  );
}
