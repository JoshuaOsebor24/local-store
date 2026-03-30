"use client";

import Link from "next/link";
import BackButton from "../components/BackButton";
import { useAuthState } from "../lib/auth";
import { PRO_BENEFITS } from "../lib/proBenefits";
import { isAuthHomeOnlyTestMode, TestModeDisabledPage } from "../lib/testMode";

function BenefitRow({
  icon,
  title,
  description,
}: {
  icon: string;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-4 rounded-2xl border border-white/8 bg-white/[0.035] px-4 py-4">
      <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-white/8 text-lg shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
        <span aria-hidden="true">{icon}</span>
      </div>
      <div className="min-w-0">
        <p className="text-[15px] font-semibold text-white">{title}</p>
        <p className="mt-1 text-sm leading-6 text-slate-300">{description}</p>
      </div>
    </div>
  );
}

function DetailCard({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.035] px-4 py-4">
      <p className="text-sm font-semibold text-white">{title}</p>
      <p className="mt-2 text-sm leading-6 text-slate-300">{description}</p>
    </div>
  );
}

function ProBenefitsPageContent() {
  const authState = useAuthState();
  const user = authState.user;

  return (
    <main className="min-h-[100svh] overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.18),_transparent_28%),radial-gradient(circle_at_bottom,_rgba(14,165,233,0.14),_transparent_32%),linear-gradient(180deg,_#020617_0%,_#0b1220_50%,_#020617_100%)] text-white">
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.03)_0%,transparent_42%,transparent_58%,rgba(255,255,255,0.02)_100%)]" />
      <div className="pointer-events-none absolute left-1/2 top-10 h-64 w-64 -translate-x-1/2 rounded-full bg-sky-400/10 blur-3xl" />

      <div
        className="relative mx-auto flex min-h-[100svh] w-full max-w-md flex-col px-4 py-6 sm:px-5"
        style={{
          paddingTop: "max(env(safe-area-inset-top), 20px)",
          paddingBottom: "max(env(safe-area-inset-bottom), 20px)",
        }}
      >
        <div className="fade-slide-card flex min-h-0 flex-1 flex-col">
          <header className="mb-7 flex items-center justify-between">
            <BackButton
              fallbackHref="/profile"
              className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98]"
            >
              ← Back
            </BackButton>
            <span className="text-sm font-semibold text-white">Pro Benefits</span>
            <div className="w-[84px]" aria-hidden="true" />
          </header>

          <section className="rounded-[30px] border border-white/10 bg-white/[0.04] px-5 py-6 shadow-[0_24px_60px_rgba(2,6,23,0.52)] backdrop-blur-2xl sm:px-6">
            <div className="inline-flex rounded-full border border-sky-300/15 bg-sky-400/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-200">
              {user?.isPro ? "Neara Pro active" : "Premium preview"}
            </div>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white">
              Neara Pro
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              Check stock before you go, start chatting with stores, view and reply to
              customer messages, reserve items early, and keep every request in one place.
            </p>

            <div className="mt-7 rounded-[26px] border border-white/10 bg-slate-950/75 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                Included in Pro
              </p>
              <div className="mt-4 space-y-3">
                {PRO_BENEFITS.map((benefit) => (
                  <BenefitRow
                    key={benefit.title}
                    icon={benefit.icon}
                    title={benefit.title}
                    description={benefit.description}
                  />
                ))}
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 px-4 py-5">
              <p className="text-sm leading-6 text-slate-300">
                Use Pro from any store page. Tap <span className="font-semibold text-white">Check Availability</span> to ask if an item is in stock, reserve it before arrival, send a quick question, or manage customer conversations from your Inbox.
              </p>
            </div>

            <div className="mt-6 space-y-3.5">
              <DetailCard
                title="Where to use it"
                description="Open a store, find the product you want, then tap Check Availability. Neara opens the request screen with that product already attached."
              />
              <DetailCard
                title="What happens next"
                description="Choose Check Availability, Reserve Product, or Ask Question. Your request stays linked to that store so you can track replies and confirmed reservations."
              />
              <DetailCard
                title="Why it matters"
                description="Neara Pro helps shoppers avoid wasted trips and start chatting with stores faster, while store owners can view and reply to customer messages from one place. New Pro features will keep rolling out first here."
              />
            </div>

            <div className="mt-6">
              {user?.isPro ? (
                <Link
                  href="/"
                  className="flex h-14 w-full items-center justify-center rounded-2xl bg-white text-[15px] font-semibold leading-none text-slate-950 shadow-[0_16px_40px_rgba(255,255,255,0.14)] transition hover:bg-slate-200 active:scale-[0.99]"
                >
                  Browse stores
                </Link>
              ) : (
                <Link
                  href="/upgrade"
                  className="flex h-14 w-full items-center justify-center rounded-2xl bg-white text-[15px] font-semibold leading-none text-slate-950 shadow-[0_16px_40px_rgba(255,255,255,0.14)] transition hover:bg-slate-200 active:scale-[0.99]"
                >
                  Upgrade to Pro
                </Link>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

export default function ProBenefitsPage() {
  if (isAuthHomeOnlyTestMode()) {
    return <TestModeDisabledPage pageLabel="Pro Benefits" />;
  }

  return <ProBenefitsPageContent />;
}
