"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchAdminStats, type AdminDashboardStats } from "../lib/admin";
import {
  AdminNotice,
  AdminPageHeader,
  AdminPanel,
  AdminStatCard,
} from "./components/AdminUi";

const emptyStats: AdminDashboardStats = {
  total_users: 0,
  total_pro_users: 0,
  total_store_owners: 0,
  total_stores: 0,
  total_products: 0,
  total_chats: 0,
};

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminDashboardStats>(emptyStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    const loadStats = async () => {
      try {
        setLoading(true);
        setError("");
        const nextStats = await fetchAdminStats({
          signal: controller.signal,
        });
        setStats(nextStats);
      } catch (loadError) {
        if (loadError instanceof DOMException && loadError.name === "AbortError") {
          return;
        }

        console.error("Admin stats load failed", loadError);
        setError(loadError instanceof Error ? loadError.message : "Could not load dashboard stats.");
      } finally {
        setLoading(false);
      }
    };

    loadStats();

    return () => {
      controller.abort();
    };
  }, []);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="System overview"
        title="Admin dashboard"
        description="Track Neara usage, store activity, catalog size, and request volume from one place."
        actions={
          <Link
            href="/admin/stores"
            className="rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-slate-200 active:scale-[0.98]"
          >
            Review stores
          </Link>
        }
      />

      {error ? <AdminNotice tone="error">{error}</AdminNotice> : null}

      <section className="grid gap-4 xl:grid-cols-3 md:grid-cols-2">
        <AdminStatCard
          label="Total users"
          value={loading ? "..." : String(stats.total_users)}
          detail="Everyone with a Neara shopper or admin account."
          href="/admin/users"
        />
        <AdminStatCard
          label="Pro users"
          value={loading ? "..." : String(stats.total_pro_users)}
          detail="Users currently enabled for Pro request flows."
          href="/admin/users"
        />
        <AdminStatCard
          label="Store owners"
          value={loading ? "..." : String(stats.total_store_owners)}
          detail="Accounts currently attached to at least one store."
          href="/admin/stores"
        />
        <AdminStatCard
          label="Stores"
          value={loading ? "..." : String(stats.total_stores)}
          detail="All stores created on Neara, verified or pending."
          href="/admin/stores"
        />
        <AdminStatCard
          label="Products"
          value={loading ? "..." : String(stats.total_products)}
          detail="Catalog entries listed across the Neara marketplace."
          href="/admin/products"
        />
        <AdminStatCard
          label="Chats"
          value={loading ? "..." : String(stats.total_chats)}
          detail="Conversation threads started between shoppers and stores."
          href="/admin/chats"
        />
      </section>

      <AdminPanel
        title="Operational focus"
        description="Use the dashboard sections below to moderate the system without affecting the public Neara UI."
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Link
            href="/admin/users"
            className="rounded-2xl border border-white/10 bg-white/5 px-4 py-4 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8"
          >
            Open user directory
          </Link>
          <Link
            href="/admin/stores"
            className="rounded-2xl border border-white/10 bg-white/5 px-4 py-4 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8"
          >
            Verify stores
          </Link>
          <Link
            href="/admin/products"
            className="rounded-2xl border border-white/10 bg-white/5 px-4 py-4 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8"
          >
            Inspect products
          </Link>
          <Link
            href="/admin/chats"
            className="rounded-2xl border border-white/10 bg-white/5 px-4 py-4 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8"
          >
            Review requests
          </Link>
        </div>
      </AdminPanel>
    </div>
  );
}
