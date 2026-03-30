"use client";

import Link from "next/link";
import BackButton from "../components/BackButton";
import { isAuthHomeOnlyTestMode, TestModeDisabledPage } from "../lib/testMode";

export default function CartPage() {
  if (isAuthHomeOnlyTestMode()) {
    return <TestModeDisabledPage pageLabel="Cart" />;
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100">
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-12">
        <header className="flex items-center justify-between">
          <BackButton
            className="rounded-full border border-slate-700 bg-slate-800/70 px-4 py-2 text-sm font-semibold text-slate-100 shadow-sm transition hover:border-slate-500 active:scale-95"
          >
            ← Back
          </BackButton>
          <span className="text-xs uppercase tracking-[0.2em] text-slate-400">
            Cart
          </span>
        </header>

        <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl shadow-blue-900/30">
          <h1 className="text-xl font-semibold text-white">Cart</h1>
          <p className="mt-2 text-sm text-slate-300">
            Cart and checkout are coming soon. Continue browsing stores while we finish this
            flow.
          </p>
          <div className="mt-4 flex gap-3">
            <Link
              href="/search"
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-blue-900/40 transition hover:bg-blue-500 active:scale-95"
            >
              Find products
            </Link>
            <Link
              href="/"
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-slate-500 active:scale-95"
            >
              Go home
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
