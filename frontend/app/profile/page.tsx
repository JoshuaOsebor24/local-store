"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import BackButton from "../components/BackButton";
import Button, { buttonClassName } from "../components/Button";
import EmptyState from "../components/EmptyState";
import ErrorBoundary from "../components/ErrorBoundary";
import InlineNotice from "../components/InlineNotice";
import SectionHeader from "../components/SectionHeader";
import TextField from "../components/TextField";
import { getApiBase } from "../lib/apiBase";
import { logout, useAuthState } from "../lib/auth";
import { fetchOwnerStores, type OwnerStore } from "../lib/ownerStore";
import { getChatNavigationItem, type ChatNavigationItem } from "../lib/roles";
import {
  updateStoredUser,
} from "../lib/session";
import { areStoreOwnerFeaturesEnabled } from "../lib/testMode";

function ProfilePanelContent({
  handleLogout,
  handleSaveSettings,
  chatNavigationItem,
  isAdmin,
  isPro,
  isStoreOwner,
  loading,
  message,
  planLabel,
  primaryStore,
  roleBadges,
  settingsEmail,
  setSettingsEmail,
  settingsName,
  setSettingsName,
  settingsNotice,
  storeOwnerFeaturesEnabled,
  storeSummary,
  subtitle,
  title,
  user,
  view,
}: {
  handleLogout: () => void;
  handleSaveSettings: () => void;
  chatNavigationItem: ChatNavigationItem | null;
  isAdmin: boolean;
  isPro: boolean;
  isStoreOwner: boolean;
  loading: boolean;
  message: string;
  planLabel: string;
  primaryStore: OwnerStore | null;
  roleBadges: string[];
  settingsEmail: string;
  setSettingsEmail: (value: string) => void;
  settingsName: string;
  setSettingsName: (value: string) => void;
  settingsNotice: string;
  storeOwnerFeaturesEnabled: boolean;
  storeSummary: string;
  subtitle: string;
  title: string;
  user: ReturnType<typeof useAuthState>["user"];
  view: string | null;
}) {
  return (
    <>
      <SectionHeader
        title={user?.name || "Your Neara account"}
        subtitle={subtitle}
        action={
          <p className="pt-1 text-xs font-semibold uppercase tracking-[0.18em] text-sky-200">
            {title}
          </p>
        }
      />

      {view === "settings" ? (
        <>
          <div className="mt-7 grid gap-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <TextField
                id="settings-name"
                label="Display name"
                value={settingsName}
                onChange={setSettingsName}
                placeholder="Your name"
                containerClassName="space-y-0"
                shellClassName="mt-3 rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 shadow-none focus-within:border-blue-400/40 focus-within:bg-slate-950/70 focus-within:shadow-none"
                inputClassName="text-sm text-white placeholder:text-slate-500"
              />
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <TextField
                id="settings-email"
                label="Email"
                value={settingsEmail}
                onChange={setSettingsEmail}
                placeholder="you@example.com"
                inputMode="email"
                containerClassName="space-y-0"
                shellClassName="mt-3 rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 shadow-none focus-within:border-blue-400/40 focus-within:bg-slate-950/70 focus-within:shadow-none"
                inputClassName="text-sm text-white placeholder:text-slate-500"
              />
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs uppercase tracking-[0.16em] text-slate-400">
                Preferences
              </p>
              <div className="mt-3 space-y-3 text-sm text-slate-300">
                <div className="flex items-center justify-between rounded-2xl bg-slate-950/50 px-4 py-3">
                  <span>Location-based store suggestions</span>
                  <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-100">
                    On
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-2xl bg-slate-950/50 px-4 py-3">
                  <span>Saved-store sync</span>
                  <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-100">
                    On
                  </span>
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-rose-400/20 bg-rose-400/10 p-4">
              <p className="text-xs uppercase tracking-[0.16em] text-rose-100">
                Account
              </p>
              <p className="mt-2 text-sm text-rose-50/90">
                Log out from this device. You can sign back in anytime.
              </p>
              <Button
                type="button"
                variant="secondary"
                onClick={handleLogout}
                className="mt-4 rounded-2xl border-rose-300/25 bg-rose-500/12 px-5 text-rose-50 hover:border-rose-300/35 hover:bg-rose-500/18"
              >
                Log Out
              </Button>
            </div>
            {settingsNotice ? (
              <InlineNotice tone="success" className="mt-0 rounded-2xl px-4 py-3">
                {settingsNotice}
              </InlineNotice>
            ) : null}
            <div className="flex flex-wrap gap-3.5 pt-1">
              <Button type="button" onClick={handleSaveSettings} className="rounded-2xl px-5">
                Save Changes
              </Button>
              <Link
                href="/profile"
                className={buttonClassName({
                  variant: "secondary",
                  className: "rounded-2xl px-5",
                })}
              >
                Back to Profile
              </Link>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="mt-7 grid gap-3.5 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs uppercase tracking-[0.16em] text-slate-400">Email</p>
              <p className="mt-2 text-sm font-medium text-white">
                {user?.email || "Not available"}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs uppercase tracking-[0.16em] text-slate-400">Phone</p>
              <p className="mt-2 text-sm font-medium text-white">
                {user?.phone_number || "Not provided"}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-3.5 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs uppercase tracking-[0.16em] text-slate-400">
                Current plan
              </p>
              <p className="mt-2 text-lg font-semibold text-white">{planLabel}</p>
              <p className="mt-1 text-sm text-slate-300">
                {isPro
                  ? "Availability checks, reservations, and request tracking are on."
                  : "Upgrade to check stock, reserve items, and track requests."}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs uppercase tracking-[0.16em] text-slate-400">
                Account roles
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {roleBadges.map((roleLabel) => (
                  <span
                    key={roleLabel}
                    className="rounded-full border border-white/10 bg-white/8 px-3 py-1 text-xs font-semibold text-white"
                  >
                    {roleLabel}
                  </span>
                ))}
                {isAdmin ? (
                  <span className="rounded-full border border-sky-400/20 bg-sky-400/10 px-3 py-1 text-xs font-semibold text-sky-100">
                    Admin
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-5">
            <p className="text-xs uppercase tracking-[0.16em] text-slate-400">Primary store</p>
            <p className="mt-2 text-lg font-semibold text-white">
              {storeOwnerFeaturesEnabled
                ? primaryStore?.store_name || "No store yet"
                : "Store tools disabled in test mode"}
            </p>
            <p className="mt-1 text-sm text-slate-300">
              {storeOwnerFeaturesEnabled
                ? storeSummary
                : "Normal user dashboard flow is active."}
            </p>
          </div>

          <Link
            href={isPro ? "/pro-benefits" : "/upgrade"}
            className="mt-6 block rounded-2xl border border-sky-400/20 bg-sky-400/10 p-5 transition hover:border-sky-300/35 hover:bg-sky-400/14 active:scale-[0.99]"
          >
            {!isPro ? (
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-200">
                Upgrade plan
              </p>
            ) : null}
            <div className="mt-2 flex items-center justify-between gap-3">
              <div>
                <p className="text-base font-semibold text-white">
                  {isPro ? "Pro benefits" : "Upgrade to Pro"}
                </p>
                <p className="mt-1 text-sm text-slate-200">
                  {isPro
                    ? "All your premium features in one place."
                    : "Check stock, reserve items, and track requests."}
                </p>
              </div>
              <span className="text-sm font-semibold text-sky-100">Open →</span>
            </div>
          </Link>
        </>
      )}

      {view !== "settings" && loading ? (
        <EmptyState
          title="Loading profile..."
          className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-4"
        />
      ) : null}

      {view !== "settings" && !loading && message ? (
        <EmptyState
          title={message}
          className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-4"
        />
      ) : null}

      {view !== "settings" ? (
        <div className="mt-7 grid gap-3.5 sm:grid-cols-2">
          {storeOwnerFeaturesEnabled && primaryStore ? (
            <>
              <Link
                href={`/store/${primaryStore.id}`}
                className={buttonClassName({
                  className: "rounded-2xl px-4 py-4 text-center font-semibold",
                })}
              >
                My Store
              </Link>
            </>
          ) : storeOwnerFeaturesEnabled ? (
            <Link
              href="/store-mode"
              className={buttonClassName({
                className: "rounded-2xl px-4 py-4 text-center font-semibold",
              })}
            >
              Store Mode
            </Link>
          ) : chatNavigationItem?.label === "Chats" ? (
            <Link
              href={chatNavigationItem.href}
              className={buttonClassName({
                variant: "secondary",
                className: "rounded-2xl px-4 py-4 text-center font-semibold",
              })}
            >
              {chatNavigationItem.label}
            </Link>
          ) : null}

          {storeOwnerFeaturesEnabled && isStoreOwner && chatNavigationItem?.label === "Inbox" ? (
            <Link
              href={chatNavigationItem.href}
              className={buttonClassName({
                variant: "secondary",
                className: "rounded-2xl px-4 py-4 text-center font-semibold",
              })}
            >
              {chatNavigationItem.label}
            </Link>
          ) : null}

          {storeOwnerFeaturesEnabled && isAdmin ? (
            <Link
              href="/admin"
              className={buttonClassName({
                variant: "secondary",
                className:
                  "rounded-2xl border-sky-400/20 bg-sky-400/10 px-4 py-4 text-center font-semibold text-sky-100 hover:border-sky-300/35 hover:bg-sky-400/15",
              })}
            >
              Admin Dashboard
            </Link>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function FullProfilePage() {
  const router = useRouter();
  const apiBase = getApiBase();
  const authState = useAuthState();
  const searchParams = useSearchParams();
  const view = searchParams.get("view");
  const user = authState.user;

  const [stores, setStores] = useState<OwnerStore[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [settingsName, setSettingsName] = useState("");
  const [settingsEmail, setSettingsEmail] = useState("");
  const [settingsNotice, setSettingsNotice] = useState("");

  useEffect(() => {
    console.log("Profile page loaded");
  }, []);

  useEffect(() => {
    setSettingsName(user?.name || "");
    setSettingsEmail(user?.email || "");
  }, [user?.email, user?.name]);

  useEffect(() => {
    if (!authState.hydrated) {
      return;
    }

    const controller = new AbortController();

    const loadStores = async () => {
      const storeOwnerFeaturesEnabled = areStoreOwnerFeaturesEnabled();
      const isStoreOwnerUser = authState.isStoreOwner;

      if (!storeOwnerFeaturesEnabled || !isStoreOwnerUser) {
        setStores([]);
        setLoading(false);
        setMessage("");
        return;
      }

      try {
        const result = await fetchOwnerStores({
          apiBase,
          signal: controller.signal,
        });

        if (result.status === "ok") {
          setStores(result.stores);
          updateStoredUser({
            isStoreOwner: result.stores.length > 0,
            primary_store_id: result.stores[0]?.id ?? null,
          });
          setMessage("");
          return;
        }

        if (result.status === "no-store") {
          setStores([]);
          updateStoredUser({
            isStoreOwner: false,
            primary_store_id: null,
          });
          setMessage("No store yet.");
          return;
        }

        setStores([]);
        updateStoredUser({
          isStoreOwner: false,
          primary_store_id: null,
        });
        setMessage("Log in to view your account.");
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        console.error("Profile owner store fetch failed", error);
        setStores([]);
        setMessage("Couldn't load your account.");
      } finally {
        setLoading(false);
      }
    };

    loadStores();

    return () => {
      controller.abort();
    };
  }, [apiBase, authState.hydrated, authState.isStoreOwner]);

  const primaryStore = stores[0] ?? null;
  const title = view === "settings" ? "Settings" : "Profile";
  const subtitle =
    view === "settings"
      ? "Manage editable account details and app preferences."
      : "Your account summary, plan, and saved-store access.";

  const storeSummary = useMemo(() => {
    if (!primaryStore) {
      return "Create a store to start selling.";
    }

    return primaryStore.address || primaryStore.category || "Ready on Neara";
  }, [primaryStore]);
  const roleBadges = useMemo(() => {
    const roles = Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles : ["user"];

    return roles.map((role) => {
      if (role === "pro") {
        return "Pro User";
      }

      if (role === "store_owner") {
        return "Store Owner";
      }

      return "Normal User";
    });
  }, [user?.roles]);
  const isPro = authState.isPro;
  const isStoreOwner = authState.isStoreOwner;
  const isAdmin = authState.isAdmin;
  const storeOwnerFeaturesEnabled = areStoreOwnerFeaturesEnabled();
  const planLabel = isPro ? "Pro User" : "Normal User";
  const chatNavigationItem = getChatNavigationItem({
    isAuthenticated: authState.isAuthenticated,
    isPro,
    isStoreOwner,
  });

  const handleSaveSettings = () => {
    const trimmedName = settingsName.trim();
    const trimmedEmail = settingsEmail.trim();

    updateStoredUser({
      name: trimmedName || user?.name || "",
      email: trimmedEmail || user?.email || "",
    });

    setSettingsNotice("Account details updated on this device.");
    window.setTimeout(() => {
      setSettingsNotice("");
    }, 2400);
  };

  const handleLogout = () => {
    logout();
    router.replace("/register");
  };

  return (
    <main className="min-h-[100svh] bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.18),_transparent_32%),linear-gradient(180deg,_#020617_0%,_#0f172a_45%,_#020617_100%)] text-white">
      <div className="mx-auto flex w-full max-w-3xl flex-col px-4 pb-12 pt-6 sm:px-5">
        <header className="mb-7 flex items-center justify-between">
          <BackButton
            fallbackHref="/"
            className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98]"
          >
            ← Back
          </BackButton>
          <span className="text-xs uppercase tracking-[0.18em] text-slate-400">
            Neara
          </span>
        </header>

        <section className="rounded-[28px] border border-white/10 bg-slate-900/70 p-5 shadow-[0_30px_80px_rgba(2,6,23,0.52)] backdrop-blur-xl sm:p-6">
          <ErrorBoundary
            sectionName="profile-panel"
            title="Couldn't load this section."
            body="Try refreshing. Your account is still signed in."
            fallbackClassName="mt-6"
            resetKey={`${view || "profile"}:${user?.id || "guest"}:${primaryStore?.id || "none"}`}
          >
            <ProfilePanelContent
              chatNavigationItem={chatNavigationItem}
              handleLogout={handleLogout}
              handleSaveSettings={handleSaveSettings}
              isAdmin={isAdmin}
              isPro={isPro}
              isStoreOwner={isStoreOwner}
              loading={loading}
              message={message}
              planLabel={planLabel}
              primaryStore={primaryStore}
              roleBadges={roleBadges}
              settingsEmail={settingsEmail}
              setSettingsEmail={setSettingsEmail}
              settingsName={settingsName}
              setSettingsName={setSettingsName}
              settingsNotice={settingsNotice}
              storeOwnerFeaturesEnabled={storeOwnerFeaturesEnabled}
              storeSummary={storeSummary}
              subtitle={subtitle}
              title={title}
              user={user}
              view={view}
            />
          </ErrorBoundary>
        </section>
      </div>
    </main>
  );
}

export default function ProfilePage() {
  return <FullProfilePage />;
}
