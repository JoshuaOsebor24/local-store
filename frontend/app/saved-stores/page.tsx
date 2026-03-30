"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import BackButton from "../components/BackButton";
import Button, { buttonClassName } from "../components/Button";
import EmptyState from "../components/EmptyState";
import ErrorBoundary from "../components/ErrorBoundary";
import InlineNotice from "../components/InlineNotice";
import SectionHeader from "../components/SectionHeader";
import { getApiBase } from "../lib/apiBase";
import { useAuthState } from "../lib/auth";
import { APP_MESSAGES } from "../lib/messages";
import {
  SAVED_STORES_CHANGED_EVENT,
  getSavedStores,
  readStoredSavedStores,
  removeStoredSavedStore,
  type SavedStoreRecord,
  unsaveStore,
  upsertStoredSavedStore,
} from "../lib/savedStores";
import { isTestModeRouteDisabled, TestModeDisabledPage } from "../lib/testMode";

type Notice = {
  type: "error" | "success";
  text: string;
} | null;

function formatSavedAt(value?: string) {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function SavedStoresPanel({
  isLoading,
  notice,
  onRemove,
  removingStoreId,
  savedStores,
}: {
  isLoading: boolean;
  notice: Notice;
  onRemove: (store: SavedStoreRecord) => void;
  removingStoreId: number | null;
  savedStores: SavedStoreRecord[];
}) {
  return (
    <>
      {notice ? (
        <InlineNotice tone={notice.type === "error" ? "error" : "success"}>
          {notice.text}
        </InlineNotice>
      ) : null}

      {isLoading && savedStores.length === 0 ? (
        <div className="mt-6 text-sm text-slate-300">{APP_MESSAGES.loading}</div>
      ) : savedStores.length === 0 ? (
        <EmptyState
          title={APP_MESSAGES.noSavedStoresTitle}
          body={APP_MESSAGES.noSavedStoresBody}
        />
      ) : (
        <div className="mt-7 space-y-3.5">
          {savedStores.map((store) => {
            const savedAt = formatSavedAt(store.created_at);

            return (
              <article
                key={store.store_id}
                className="rounded-[24px] border border-white/8 bg-white/[0.03] p-5"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <Link
                    href={`/store/${store.store_id}`}
                    className="flex min-w-0 flex-1 gap-4 rounded-[20px] p-1 transition hover:bg-white/[0.03]"
                  >
                    <div className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
                      {store.image_url ? (
                        <img
                          src={store.image_url}
                          alt={store.store_name}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.24),_transparent_58%),linear-gradient(180deg,_rgba(15,23,42,0.92),_rgba(2,6,23,1))] text-lg font-semibold text-white">
                          {store.store_name.charAt(0).toUpperCase()}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-lg font-semibold text-white">
                          {store.store_name}
                        </h2>
                        {store.verified ? (
                          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-100">
                            Verified
                          </span>
                        ) : null}
                      </div>

                      <p className="mt-2 text-sm text-slate-300">
                        {store.category || "Local store"}
                      </p>
                      <p className="mt-1 text-sm text-slate-400">
                        {store.address || "No address yet"}
                      </p>
                      {savedAt ? (
                        <p className="mt-3 text-xs text-slate-500">
                          Saved {savedAt}
                        </p>
                      ) : null}
                    </div>
                  </Link>

                  <Button
                    type="button"
                    onClick={() => void onRemove(store)}
                    disabled={removingStoreId === store.store_id}
                    variant="danger"
                    className="self-start px-4"
                  >
                    {removingStoreId === store.store_id ? "Removing..." : "Remove"}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

function SavedStoresPageContent() {
  const apiBase = useMemo(() => getApiBase(), []);
  const authState = useAuthState();
  const [mounted, setMounted] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [savedStores, setSavedStores] = useState<SavedStoreRecord[]>([]);
  const [notice, setNotice] = useState<Notice>(null);
  const [removingStoreId, setRemovingStoreId] = useState<number | null>(null);

  useEffect(() => {
    setMounted(true);
    console.log("Saved stores page loaded");
  }, []);

  useEffect(() => {
    let cancelled = false;

    const syncLocalState = () => {
      if (cancelled) {
        return;
      }

      setSavedStores(readStoredSavedStores());
      setSessionReady(true);
    };

    const syncFromBackend = async () => {
      const token = authState.token;

      syncLocalState();

      if (!token) {
        if (!cancelled) {
          setIsLoading(false);
        }
        return;
      }

      if (!cancelled && readStoredSavedStores().length === 0) {
        setIsLoading(true);
      }

      try {
        const stores = await getSavedStores({
          apiBase,
          token,
        });

        if (!cancelled) {
          setSavedStores(stores);
        }
      } catch {
        if (!cancelled) {
          setNotice({
            type: "error",
            text: APP_MESSAGES.genericError,
          });
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void syncFromBackend();

    const handleStorage = (event: StorageEvent) => {
      if (
        event.key &&
        event.key !== "token" &&
        event.key !== "user" &&
        !event.key.startsWith("neara:saved-stores:v1")
      ) {
        return;
      }

      syncLocalState();
    };

    const handleSavedStoresChanged = () => {
      syncLocalState();
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener(SAVED_STORES_CHANGED_EVENT, handleSavedStoresChanged);

    return () => {
      cancelled = true;
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(SAVED_STORES_CHANGED_EVENT, handleSavedStoresChanged);
    };
  }, [apiBase, authState.token]);

  const handleRemove = async (store: SavedStoreRecord) => {
    const token = authState.token;

    if (!token || removingStoreId === store.store_id) {
      return;
    }

    setRemovingStoreId(store.store_id);
    setNotice(null);
    console.log("Saved store toggled", {
      action: "remove",
      storeId: store.store_id,
      storeName: store.store_name,
    });
    removeStoredSavedStore(store.store_id);
    setSavedStores((current) => current.filter((item) => item.store_id !== store.store_id));

    try {
      await unsaveStore({
        apiBase,
        storeId: store.store_id,
        token,
      });

      const stores = await getSavedStores({
        apiBase,
        token,
      });

      setSavedStores(stores);
      setNotice({
        type: "success",
        text: "Removed from saved.",
      });
    } catch {
      upsertStoredSavedStore(store);
      setSavedStores(readStoredSavedStores());
      setNotice({
        type: "error",
        text: APP_MESSAGES.genericError,
      });
    } finally {
      setRemovingStoreId(null);
    }
  };

  if (!mounted || !sessionReady) {
    return (
      <main className="min-h-svh bg-[linear-gradient(180deg,_#020617_0%,_#020617_55%,_#000000_100%)] px-4 py-6 text-slate-100 sm:px-5">
        <div className="mx-auto max-w-3xl">
          <div className="py-8 text-center text-sm text-slate-300">{APP_MESSAGES.loading}</div>
        </div>
      </main>
    );
  }

  if (!authState.isAuthenticated) {
    return (
      <main className="min-h-svh bg-[linear-gradient(180deg,_#020617_0%,_#020617_55%,_#000000_100%)] px-4 py-6 text-slate-100 sm:px-5">
        <div className="mx-auto max-w-xl">
          <header className="mb-7 flex items-center justify-between">
            <BackButton
              className="border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/8 active:scale-[0.98]"
            >
              ← Back
            </BackButton>
            <span className="text-xs uppercase tracking-[0.18em] text-slate-400">Neara</span>
          </header>

          <div className="rounded-[28px] border border-white/10 bg-slate-950/80 p-6 shadow-[0_30px_80px_rgba(0,0,0,0.32)] backdrop-blur-xl">
            <span className="inline-flex rounded-full border border-blue-400/20 bg-blue-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-blue-100">
              Neara
            </span>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">
              Saved Stores
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-400">
              Log in to view your saved stores.
            </p>

            <div className="mt-7 flex flex-wrap gap-3.5">
              <Link
                href="/login?returnTo=%2Fsaved-stores"
                className={buttonClassName({ fullWidth: true })}
              >
                Log In
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-svh bg-[linear-gradient(180deg,_#020617_0%,_#020617_55%,_#000000_100%)] px-4 py-6 text-slate-100 sm:px-5">
      <div className="mx-auto max-w-3xl">
        <header className="mb-7 flex items-center justify-between">
          <BackButton className="border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/8 active:scale-[0.98]">
            ← Back
          </BackButton>
          <span className="text-xs uppercase tracking-[0.18em] text-slate-400">Neara</span>
        </header>

        <div className="rounded-[28px] border border-white/10 bg-slate-950/80 p-6 shadow-[0_30px_80px_rgba(0,0,0,0.32)] backdrop-blur-xl">
          <div>
            <span className="inline-flex rounded-full border border-blue-400/20 bg-blue-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-blue-100">
              Neara
            </span>
            <div className="mt-4">
              <SectionHeader
                title="Saved Stores"
                subtitle="Saved stores sync with your account."
              />
            </div>
          </div>

          <ErrorBoundary
            sectionName="saved-stores-list"
            title="Couldn't load saved stores."
            body="Try refreshing. Your account and navigation are still available."
            fallbackClassName="mt-6"
            resetKey={`${savedStores.length}:${isLoading}:${notice?.text || ""}`}
          >
            <SavedStoresPanel
              isLoading={isLoading}
              notice={notice}
              onRemove={handleRemove}
              removingStoreId={removingStoreId}
              savedStores={savedStores}
            />
          </ErrorBoundary>
        </div>
      </div>
    </main>
  );
}

export default function SavedStoresPage() {
  if (isTestModeRouteDisabled("saved-stores")) {
    return <TestModeDisabledPage pageLabel="Saved Stores" />;
  }

  return <SavedStoresPageContent />;
}
