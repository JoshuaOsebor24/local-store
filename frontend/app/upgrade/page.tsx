"use client";

import Link from "next/link";
import { startTransition, useMemo, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import BackButton from "../components/BackButton";
import { getApiBase, requestJsonApiWithFallback } from "../lib/apiBase";
import { useAuthState } from "../lib/auth";
import { PRO_BENEFITS, type ProBenefit } from "../lib/proBenefits";
import { updateStoredUser, type StoredUser } from "../lib/session";
import { isTestModeRouteDisabled, TestModeDisabledPage } from "../lib/testMode";

type Notice = {
  type: "success" | "error";
  text: string;
} | null;

function BenefitRow({ benefit }: { benefit: ProBenefit }) {
  return (
    <div className="flex items-start gap-4 rounded-2xl border border-white/8 bg-white/[0.035] px-4 py-4">
      <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-white/8 text-lg shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
        <span aria-hidden="true">{benefit.icon}</span>
      </div>
      <div className="min-w-0">
        <p className="text-[15px] font-semibold text-white">{benefit.title}</p>
        <p className="mt-1 text-sm leading-6 text-slate-300">
          {benefit.description}
        </p>
      </div>
    </div>
  );
}

function UpgradeShell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-[100svh] overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.18),_transparent_28%),radial-gradient(circle_at_bottom,_rgba(14,165,233,0.14),_transparent_32%),linear-gradient(180deg,_#020617_0%,_#0b1220_50%,_#020617_100%)] text-white">
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.03)_0%,transparent_42%,transparent_58%,rgba(255,255,255,0.02)_100%)]" />
      <div className="pointer-events-none absolute left-1/2 top-10 h-64 w-64 -translate-x-1/2 rounded-full bg-sky-400/10 blur-3xl" />
      {children}
    </main>
  );
}

function UpgradePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const apiBase = useMemo(() => getApiBase(), []);
  const authState = useAuthState();
  const requestedReturnTo = searchParams.get("returnTo") || "/";

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const user = authState.user;
  const hasToken = authState.isAuthenticated;

  const isPro = Boolean(user?.isPro);

  const handleUpgrade = async () => {
    if (!user || !hasToken || isSubmitting || isPro) {
      return;
    }

    setIsSubmitting(true);
    setNotice(null);

    try {
      const token = authState.token;

      const {
        payload,
        response,
      } = await requestJsonApiWithFallback<{
        message?: string;
        user?: StoredUser;
      }>("/auth/roles/pro", {
        apiBase,
        headers: {
          Authorization: `Bearer ${token}`,
        },
        logLabel: "upgrade pro role",
        method: "PATCH",
      });

      if (!response.ok && response.status !== 409) {
        setNotice({
          type: "error",
          text:
            payload && typeof payload === "object" && typeof payload.message === "string"
              ? payload.message
              : "Couldn't activate Pro right now.",
        });
        return;
      }

      const nextUser = updateStoredUser({
        ...(payload?.user || {}),
        isPro: true,
        premium_status: true,
      });

      if (!nextUser) {
        setNotice({
          type: "error",
          text: "Couldn't activate Pro right now.",
        });
        return;
      }

      setNotice({
        type: "success",
        text:
          payload && typeof payload === "object" && typeof payload.message === "string"
            ? payload.message
            : "Pro activated.",
      });

      startTransition(() => {
        router.replace(requestedReturnTo);
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!authState.hydrated) {
    return (
      <UpgradeShell>
        <div className="mx-auto flex min-h-[100svh] w-full max-w-md items-center justify-center px-4 py-8">
          <div className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-300 backdrop-blur-xl">
            Loading Pro...
          </div>
        </div>
      </UpgradeShell>
    );
  }

  return (
    <UpgradeShell>
      <div
        className="relative mx-auto flex min-h-[100svh] w-full max-w-md flex-col px-4 py-6 sm:px-5"
        style={{
          paddingTop: "max(env(safe-area-inset-top), 20px)",
          paddingBottom: "max(env(safe-area-inset-bottom), 20px)",
        }}
      >
        <div className="fade-slide-card flex min-h-0 flex-1 flex-col">
          <header className="mb-6 flex items-center justify-between">
            <BackButton
              fallbackHref="/profile"
              className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98]"
            >
              ← Back
            </BackButton>
            <span className="text-sm font-semibold text-white">
              Upgrade to Pro
            </span>
            <div className="w-[84px]" aria-hidden="true" />
          </header>

          <div className="space-y-5">
            <section className="rounded-[30px] border border-white/10 bg-white/[0.04] px-5 py-6 shadow-[0_24px_60px_rgba(2,6,23,0.52)] backdrop-blur-2xl">
              <div className="inline-flex rounded-full border border-sky-300/15 bg-sky-400/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-200">
                Premium access
              </div>
              <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white">
                Neara Pro
              </h1>
              <p className="mt-3 max-w-sm text-sm leading-6 text-slate-300">
                Start chatting with stores and view or reply to customer messages with Neara Pro.
              </p>

              <div className="mt-6 overflow-hidden rounded-[26px] border border-white/10 bg-slate-950/75 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                  Pricing
                </p>
                <div className="mt-3 flex items-end gap-2">
                  <span className="text-4xl font-semibold tracking-tight text-white">
                    ₦1,500
                  </span>
                  <span className="pb-1 text-sm font-medium text-slate-400">
                    / month
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-300">Cancel anytime</p>
              </div>
            </section>

            <section className="rounded-[30px] border border-white/10 bg-white/[0.04] p-4 shadow-[0_24px_60px_rgba(2,6,23,0.52)] backdrop-blur-2xl">
              <p className="px-1 text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                Included
              </p>
              <div className="mt-4 space-y-3">
                {PRO_BENEFITS.map((benefit) => (
                  <BenefitRow key={benefit.title} benefit={benefit} />
                ))}
              </div>
            </section>

            <section className="rounded-[30px] border border-white/10 bg-slate-950/75 p-5 shadow-[0_24px_60px_rgba(2,6,23,0.5)]">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                Plan status
              </p>
              <p className="mt-2 text-lg font-semibold text-white">
                {isPro ? "Pro is active" : "You're on the basic plan"}
              </p>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                {isPro
                  ? "You can already start chatting with stores, view and reply to customer messages, check stock, reserve items, and track requests."
                  : "Upgrade to start chatting with stores, view and reply to customer messages, check stock, reserve items, and keep requests in one place."}
              </p>

              {!hasToken || !user ? (
                <div className="mt-4 rounded-2xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
                  Log in to upgrade.
                </div>
              ) : null}

              {notice ? (
                <div
                  className={`mt-4 rounded-2xl border px-4 py-3 text-sm ${
                    notice.type === "success"
                      ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-100"
                      : "border-rose-400/20 bg-rose-400/10 text-rose-100"
                  }`}
                >
                  {notice.text}
                </div>
              ) : null}

              <div className="mt-5 space-y-3">
                {!hasToken || !user ? (
                  <Link
                    href="/login?returnTo=%2Fupgrade"
                    className="flex h-14 w-full items-center justify-center rounded-2xl bg-white text-[15px] font-semibold text-slate-950 shadow-[0_16px_40px_rgba(255,255,255,0.14)] transition hover:bg-slate-200 active:scale-[0.99]"
                  >
                    Log In
                  </Link>
                ) : isPro ? (
                  <Link
                    href="/"
                    className="flex h-14 w-full items-center justify-center rounded-2xl bg-white text-[15px] font-semibold text-slate-950 shadow-[0_16px_40px_rgba(255,255,255,0.14)] transition hover:bg-slate-200 active:scale-[0.99]"
                  >
                    Go Home
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={handleUpgrade}
                    disabled={isSubmitting}
                    className="flex h-14 w-full items-center justify-center rounded-2xl bg-white text-[15px] font-semibold text-slate-950 shadow-[0_16px_40px_rgba(255,255,255,0.14)] transition hover:bg-slate-200 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-white/20 disabled:text-slate-500 disabled:shadow-none"
                  >
                    {isSubmitting ? "Activating Pro..." : "Upgrade Now"}
                  </button>
                )}

                <p className="text-center text-xs font-medium text-slate-400">
                  Secure payment • Instant access
                </p>
              </div>
            </section>
          </div>
        </div>
      </div>
    </UpgradeShell>
  );
}

export default function UpgradePage() {
  if (isTestModeRouteDisabled("upgrade")) {
    return <TestModeDisabledPage pageLabel="Upgrade" />;
  }

  return <UpgradePageContent />;
}
