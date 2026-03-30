import Link from "next/link";

export type TestMode = "off" | "auth-home-only";

export const TEST_MODE: TestMode = "auth-home-only";

type EnabledRouteKey =
  | "home"
  | "login"
  | "owner-login"
  | "register"
  | "store-mode"
  | "store-signup"
  | "profile-basic"
  | "search"
  | "saved-stores"
  | "store-detail"
  | "store-products-add"
  | "help"
  | "upgrade";

const AUTH_HOME_ONLY_ENABLED_ROUTES = new Set<EnabledRouteKey>([
  "home",
  "login",
  "owner-login",
  "register",
  "store-mode",
  "store-signup",
  "profile-basic",
  "search",
  "saved-stores",
  "store-detail",
  "store-products-add",
  "help",
  "upgrade",
]);

export function isTestModeActive() {
  return TEST_MODE !== "off";
}

export function isAuthHomeOnlyTestMode() {
  return TEST_MODE === "auth-home-only";
}

export function areStoreOwnerFeaturesEnabled() {
  return (
    isTestModeRouteEnabled("store-mode") &&
    isTestModeRouteEnabled("store-signup") &&
    isTestModeRouteEnabled("store-detail") &&
    isTestModeRouteEnabled("store-products-add")
  );
}

export function isTestModeRouteEnabled(routeKey: EnabledRouteKey) {
  if (!isAuthHomeOnlyTestMode()) {
    return true;
  }

  return AUTH_HOME_ONLY_ENABLED_ROUTES.has(routeKey);
}

export function isTestModeRouteDisabled(routeKey: EnabledRouteKey) {
  return !isTestModeRouteEnabled(routeKey);
}

export function TestModeDisabledPage({
  pageLabel,
}: {
  pageLabel?: string;
}) {
  return (
    <main className="flex min-h-[100svh] items-center justify-center bg-[linear-gradient(180deg,_#020617_0%,_#0f172a_52%,_#020617_100%)] px-4 text-white">
      <div className="w-full max-w-md rounded-[28px] border border-white/10 bg-slate-900/80 p-6 text-center shadow-[0_30px_80px_rgba(2,6,23,0.52)] backdrop-blur-xl">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-sky-200">
          Neara Test Mode
        </p>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">
          Temporarily disabled for testing
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-300">
          {pageLabel ? `${pageLabel} is` : "This page is"} temporarily disabled for testing.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex rounded-full bg-white px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-slate-200 active:scale-[0.98]"
        >
          Back to Home
        </Link>
      </div>
    </main>
  );
}
