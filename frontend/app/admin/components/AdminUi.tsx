"use client";

import Link from "next/link";
import type { ReactNode } from "react";

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <section className="rounded-[30px] border border-white/10 bg-slate-900/70 p-5 shadow-[0_30px_80px_rgba(2,6,23,0.48)] backdrop-blur-xl sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200">
            {eyebrow}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">{description}</p>
        </div>
        {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
      </div>
    </section>
  );
}

export function AdminPanel({
  title,
  description,
  children,
  action,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="rounded-[28px] border border-white/10 bg-slate-900/68 p-5 shadow-[0_26px_70px_rgba(2,6,23,0.4)] backdrop-blur-xl">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-white">{title}</h2>
          {description ? <p className="mt-1 text-sm text-slate-300">{description}</p> : null}
        </div>
        {action ? <div className="flex-shrink-0">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function AdminStatCard({
  label,
  value,
  detail,
  href,
}: {
  label: string;
  value: string;
  detail: string;
  href?: string;
}) {
  const content = (
    <>
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">{label}</p>
      <p className="mt-5 text-4xl font-semibold tracking-tight text-white">{value}</p>
      <p className="mt-3 text-sm leading-6 text-slate-300">{detail}</p>
    </>
  );

  const className =
    "rounded-[28px] border border-white/10 bg-white/[0.04] p-5 shadow-[0_18px_46px_rgba(2,6,23,0.3)] transition hover:border-white/16 hover:bg-white/[0.06]";

  if (href) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }

  return <div className={className}>{content}</div>;
}

export function AdminStatusPill({
  tone,
  children,
}: {
  tone: "neutral" | "success" | "warning" | "danger" | "info";
  children: ReactNode;
}) {
  const toneClass =
    tone === "success"
      ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-100"
      : tone === "warning"
        ? "border-amber-400/20 bg-amber-400/10 text-amber-100"
        : tone === "danger"
          ? "border-rose-400/20 bg-rose-400/10 text-rose-100"
          : tone === "info"
            ? "border-sky-400/20 bg-sky-400/10 text-sky-100"
            : "border-white/10 bg-white/6 text-slate-200";

  return (
    <span
      className={joinClassNames(
        "inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold",
        toneClass,
      )}
    >
      {children}
    </span>
  );
}

export function AdminDataTable({
  columns,
  children,
}: {
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full border-separate border-spacing-0">
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                className="border-b border-white/8 px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.18em] text-slate-400"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function AdminTableRow({
  children,
}: {
  children: ReactNode;
}) {
  return <tr className="align-top">{children}</tr>;
}

export function AdminCell({
  children,
  muted = false,
}: {
  children: ReactNode;
  muted?: boolean;
}) {
  return (
    <td
      className={joinClassNames(
        "border-b border-white/6 px-4 py-4 text-sm",
        muted ? "text-slate-300" : "text-white",
      )}
    >
      {children}
    </td>
  );
}

export function AdminCellStack({
  title,
  subtitle,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
}) {
  return (
    <div>
      <div className="font-medium text-white">{title}</div>
      {subtitle ? <div className="mt-1 text-sm text-slate-400">{subtitle}</div> : null}
    </div>
  );
}

export function AdminActionLink({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="inline-flex rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98]"
    >
      {label}
    </Link>
  );
}

export function AdminActionButton({
  label,
  onClick,
  tone = "neutral",
  disabled = false,
}: {
  label: string;
  onClick: () => void;
  tone?: "neutral" | "danger" | "info";
  disabled?: boolean;
}) {
  const toneClass =
    tone === "danger"
      ? "border-rose-400/20 bg-rose-400/10 text-rose-100 hover:border-rose-300/30 hover:bg-rose-400/15"
      : tone === "info"
        ? "border-sky-400/20 bg-sky-400/10 text-sky-100 hover:border-sky-300/35 hover:bg-sky-400/15"
        : "border-white/10 bg-white/5 text-white hover:border-white/20 hover:bg-white/8";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={joinClassNames(
        "inline-flex rounded-xl border px-3 py-2 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        toneClass,
      )}
    >
      {label}
    </button>
  );
}

export function AdminEmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-[24px] border border-dashed border-white/12 bg-white/[0.03] px-5 py-8 text-center">
      <p className="text-base font-semibold text-white">{title}</p>
      <p className="mt-2 text-sm text-slate-300">{description}</p>
    </div>
  );
}

export function AdminNotice({
  tone,
  children,
}: {
  tone: "error" | "info";
  children: ReactNode;
}) {
  return (
    <div
      className={joinClassNames(
        "rounded-2xl border px-4 py-3 text-sm",
        tone === "error"
          ? "border-rose-400/20 bg-rose-400/10 text-rose-100"
          : "border-white/10 bg-white/5 text-slate-200",
      )}
    >
      {children}
    </div>
  );
}

export function formatAdminDate(value: string | null | undefined) {
  if (!value) {
    return "Unknown";
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return "Unknown";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parsed);
}

export function formatAdminDateTime(value: string | null | undefined) {
  if (!value) {
    return "Unknown";
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return "Unknown";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(parsed);
}

export function formatVariantSummary(
  variants: Array<{ variant_name: string | null; price: number | string | null }>,
) {
  if (!variants.length) {
    return "No variants";
  }

  return variants
    .map((variant) => {
      const label = variant.variant_name || "Default";
      const numericPrice =
        typeof variant.price === "number"
          ? variant.price
          : typeof variant.price === "string"
            ? Number(variant.price)
            : null;
      const priceLabel =
        numericPrice !== null && Number.isFinite(numericPrice)
          ? `₦${numericPrice.toLocaleString()}`
          : "No price";

      return `${label}: ${priceLabel}`;
    })
    .join(" • ");
}
