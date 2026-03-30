"use client";

type RouterLike = {
  back: () => void;
  push: (href: string) => void;
};

export function navigateBackOrFallback(router: RouterLike, fallbackHref = "/") {
  if (typeof window !== "undefined" && window.history.length > 1) {
    router.back();
    return;
  }

  router.push(fallbackHref);
}
