"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { navigateBackOrFallback } from "../lib/backNavigation";

type BackButtonProps = {
  children: ReactNode;
  className?: string;
  fallbackHref?: string;
};

export default function BackButton({
  children,
  className,
  fallbackHref = "/",
}: BackButtonProps) {
  const router = useRouter();
  const composedClassName = [
    "inline-flex h-11 min-w-[88px] items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold leading-none",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      onClick={() => navigateBackOrFallback(router, fallbackHref)}
      className={composedClassName}
    >
      {children}
    </button>
  );
}
