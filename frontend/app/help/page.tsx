"use client";

import BackButton from "../components/BackButton";
import { isTestModeRouteDisabled, TestModeDisabledPage } from "../lib/testMode";

function HelpPageContent() {
  return (
    <main className="min-h-[100svh] bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.18),_transparent_32%),linear-gradient(180deg,_#020617_0%,_#0f172a_45%,_#020617_100%)] text-white">
      <div className="mx-auto flex w-full max-w-2xl flex-col px-4 pb-10 pt-6">
        <header className="mb-6 flex items-center justify-between">
          <BackButton
            fallbackHref="/"
            className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98]"
          >
            ← Back
          </BackButton>
          <span className="text-xs uppercase tracking-[0.18em] text-slate-400">Neara</span>
        </header>

        <section className="rounded-[28px] border border-white/10 bg-slate-900/70 p-5 shadow-[0_30px_80px_rgba(2,6,23,0.52)] backdrop-blur-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-200">
            Help
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white">
            Help Center Placeholder
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">
            This route is active so navigation stays clean while the full Help page is still being
            built.
          </p>

          <div className="mt-6 grid gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm font-semibold text-white">What will go here later</p>
              <p className="mt-2 text-sm text-slate-300">
                FAQ, support options, account help, saved-store help, and upgrade guidance.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm font-semibold text-white">Current fallback</p>
              <p className="mt-2 text-sm text-slate-300">
                For now, use the app normally and keep this page as the clean in-app Help entry.
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

export default function HelpPage() {
  if (isTestModeRouteDisabled("help")) {
    return <TestModeDisabledPage pageLabel="Help" />;
  }

  return <HelpPageContent />;
}
