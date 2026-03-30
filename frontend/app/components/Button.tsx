"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost" | "accent";

export function buttonClassName({
  className = "",
  fullWidth = false,
  variant = "primary",
}: {
  className?: string;
  fullWidth?: boolean;
  variant?: ButtonVariant;
}) {
  const base =
    "rounded-xl py-3 text-sm font-medium leading-none transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60";
  const width = fullWidth ? "w-full" : "";
  const variantClassName =
    variant === "primary"
      ? "bg-white text-slate-950 hover:bg-slate-200"
      : variant === "accent"
        ? "bg-gradient-to-r from-blue-500 to-blue-600 text-white shadow-[0_18px_45px_rgba(37,99,235,0.24)] hover:from-blue-400 hover:to-blue-500"
      : variant === "danger"
        ? "border border-rose-400/25 bg-rose-400/10 text-rose-100 hover:border-rose-300/40 hover:bg-rose-400/15"
        : variant === "ghost"
          ? "bg-white/10 text-white hover:bg-white/15"
          : "border border-white/10 bg-white/5 text-white hover:border-white/20 hover:bg-white/8";

  return [base, width, variantClassName, className].filter(Boolean).join(" ");
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  fullWidth?: boolean;
  variant?: ButtonVariant;
};

export default function Button({
  children,
  className,
  fullWidth = false,
  variant = "primary",
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      className={buttonClassName({
        className,
        fullWidth,
        variant,
      })}
    >
      {children}
    </button>
  );
}
