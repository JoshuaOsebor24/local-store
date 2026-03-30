import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useEffect, useMemo, useState } from "react";
import OnboardingHint from "../../../components/OnboardingHint";
import { getApiBase } from "../../../lib/apiBase";
import { useAuthState } from "../../../lib/auth";
import { useOnboardingHint } from "../../../lib/onboardingHints";
import { getAuthRoleCapabilities } from "../../../lib/roles";
import {
  buildGoogleMapsDirectionsUrl,
  buildStorePreviewHref,
} from "../../../lib/storeMapLinks";
import {
  SAVED_STORES_CHANGED_EVENT,
  createSavedStoreStub,
  getSavedStores,
  readStoredSavedStoreIds,
  removeStoredSavedStore,
  saveStore,
  unsaveStore,
  upsertStoredSavedStore,
} from "../../../lib/savedStores";
import type { StoreData } from "../types";

const buttonBase =
  "flex min-h-11 flex-shrink-0 items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold leading-none transition-[background-color,border-color,color,box-shadow] duration-200 active:scale-95";

const PHONE_SPLIT_PATTERN = /(?:\s*(?:,|;|\/|\||\n)\s*|\s+\bor\b\s+)/i;

function normalizePhoneNumber(value: string) {
  const compact = value.trim().replace(/^00/, "+");
  return compact.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
}

function parsePhoneNumbers(value: string | null) {
  if (!value) return [];

  const seen = new Set<string>();

  return value
    .split(PHONE_SPLIT_PATTERN)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => ({
      label: item,
      href: `tel:${normalizePhoneNumber(item)}`,
    }))
    .filter((item) => {
      const dial = item.href.replace("tel:", "");

      if (dial.length < 5 || seen.has(dial)) {
        return false;
      }

      seen.add(dial);
      return true;
    });
}

function SaveIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6.75 4.75h10.5a.75.75 0 0 1 .75.75v14.02a.25.25 0 0 1-.4.2L12 15.5l-5.6 4.22a.25.25 0 0 1-.4-.2V5.5a.75.75 0 0 1 .75-.75Z"
      />
    </svg>
  );
}

const StoreActions = memo(function StoreActions({
  store,
  isOwnerView = false,
  disableInteractions = false,
}: {
  store: StoreData;
  isOwnerView?: boolean;
  disableInteractions?: boolean;
}) {
  const router = useRouter();
  const apiBase = useMemo(() => getApiBase(), []);
  const authState = useAuthState();
  const roleCapabilities = getAuthRoleCapabilities(authState);
  const [showPhoneOptions, setShowPhoneOptions] = useState(false);
  const [isRequestLockedOpen, setIsRequestLockedOpen] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaveSubmitting, setIsSaveSubmitting] = useState(false);
  const [savePulseActive, setSavePulseActive] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const saveHint = useOnboardingHint("store-save-button", {
    enabled: !isOwnerView && !isSaved && !isSaveSubmitting && !isRequestLockedOpen,
    autoHideMs: 4200,
    delayMs: 420,
  });
  const phoneOptions = useMemo(
    () => parsePhoneNumbers(store.phone_number),
    [store.phone_number],
  );
  const primaryPhone = phoneOptions[0] ?? null;
  const isLoggedIn = roleCapabilities.isAuthenticated;
  const canUseProFeatures = roleCapabilities.canUseProFeatures;
  const authToken = authState.token;

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const syncSavedState = () => {
      setIsSaved(readStoredSavedStoreIds().has(store.id));
    };

    syncSavedState();

    if (authToken) {
      void getSavedStores({
        apiBase,
        token: authToken,
      })
        .then((savedStores) => {
          setIsSaved(savedStores.some((item) => item.store_id === store.id));
        })
        .catch((error) => {
          console.warn("Saved stores sync failed", error);
        });
    }

    const handleStorage = (event: StorageEvent) => {
      if (
        event.key &&
        !event.key.startsWith("neara:saved-stores:v1")
      ) {
        return;
      }

      syncSavedState();
    };

    const handleSavedStoresChanged = () => {
      syncSavedState();
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener(SAVED_STORES_CHANGED_EVENT, handleSavedStoresChanged);

    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(SAVED_STORES_CHANGED_EVENT, handleSavedStoresChanged);
    };
  }, [apiBase, authToken, store.id]);

  const requestHref = `/chats?store=${store.id}`;
  const upgradeHref = `/upgrade?returnTo=${encodeURIComponent(requestHref)}`;
  const loginHref = `/login?returnTo=${encodeURIComponent(requestHref)}`;
  const storeHref = `/store/${store.id}`;
  const saveLoginHref = `/login?returnTo=${encodeURIComponent(storeHref)}`;
  const showOnMapHref = useMemo(
    () =>
      buildStorePreviewHref({
        storeId: store.id,
        latitude: store.latitude,
        longitude: store.longitude,
      }),
    [store.id, store.latitude, store.longitude],
  );
  const directionsHref = useMemo(
    () =>
      buildGoogleMapsDirectionsUrl({
        latitude: store.latitude,
        longitude: store.longitude,
      }),
    [store.latitude, store.longitude],
  );

  const handleRequestClick = () => {
    if (disableInteractions) {
      return;
    }

    if (!canUseProFeatures) {
      setIsRequestLockedOpen(true);
      return;
    }

    router.push(requestHref);
  };

  const handleSaveToggle = async () => {
    if (disableInteractions) {
      return;
    }

    saveHint.dismiss();

    if (!isLoggedIn) {
      router.push(saveLoginHref);
      return;
    }

    if (!authToken || isSaveSubmitting) {
      return;
    }

    const storeSnapshot = createSavedStoreStub({
      id: store.id,
      store_name: store.store_name,
      category: store.category,
      address: store.address,
      latitude: store.latitude,
      longitude: store.longitude,
      phone_number: store.phone_number,
      verified: store.verified,
      subscription_tier: store.subscription_tier,
      image_url: store.image_url,
    });
    const wasSaved = isSaved;
    const nextSavedState = !wasSaved;

    setIsSaveSubmitting(true);
    setSaveError(null);
    setSavePulseActive(true);
    console.log("Saved store toggled", {
      action: wasSaved ? "remove" : "save",
      storeId: store.id,
      storeName: store.store_name,
      source: "store-page",
    });

    if (wasSaved) {
      removeStoredSavedStore(store.id);
      setIsSaved(false);
    } else {
      upsertStoredSavedStore(storeSnapshot);
      setIsSaved(true);
    }

    try {
      if (wasSaved) {
        await unsaveStore({
          apiBase,
          storeId: store.id,
          token: authToken,
        });
      } else {
        await saveStore({
          apiBase,
          storeId: store.id,
          token: authToken,
        });
      }

      const savedStores = await getSavedStores({
        apiBase,
        token: authToken,
      });

      setIsSaved(savedStores.some((item) => item.store_id === store.id));
      console.log("Saved store toggle complete", {
        action: wasSaved ? "remove" : "save",
        storeId: store.id,
        saved: !wasSaved,
      });
    } catch (error) {
      if (wasSaved) {
        upsertStoredSavedStore(storeSnapshot);
        setIsSaved(true);
      } else {
        removeStoredSavedStore(store.id);
        setIsSaved(false);
      }

      setSaveError(
        "Something went wrong. Please try again.",
      );
      console.error("Saved store toggle failed", {
        action: wasSaved ? "remove" : "save",
        storeId: store.id,
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setIsSaveSubmitting(false);
      window.setTimeout(() => {
        setSavePulseActive(false);
      }, nextSavedState ? 260 : 180);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2.5 overflow-x-auto pb-1">
        {phoneOptions.length > 1 ? (
          <button
            type="button"
            onClick={() => {
              if (!disableInteractions) {
                setShowPhoneOptions((current) => !current);
              }
            }}
            disabled={disableInteractions}
            className={`${buttonBase} bg-white text-slate-900 shadow-lg shadow-blue-500/20 disabled:cursor-not-allowed disabled:opacity-60`}
          >
            Call
          </button>
        ) : primaryPhone ? (
          disableInteractions ? (
            <span
              className={`${buttonBase} cursor-not-allowed bg-white text-slate-900 shadow-lg shadow-blue-500/20 opacity-60`}
              aria-disabled="true"
            >
              Call
            </span>
          ) : (
            <a
              href={primaryPhone.href}
              className={`${buttonBase} bg-white text-slate-900 shadow-lg shadow-blue-500/20`}
            >
              Call
            </a>
          )
        ) : null}

        <button
          className={`${buttonBase} ${
            isSaved
              ? "border border-emerald-400/25 bg-emerald-400/12 text-emerald-100"
              : "border border-slate-700 bg-slate-800/70 text-slate-100"
          } ${savePulseActive ? "scale-[1.03] shadow-[0_0_0_6px_rgba(16,185,129,0.10)]" : ""} disabled:cursor-not-allowed disabled:opacity-60`}
          type="button"
          onClick={handleSaveToggle}
          disabled={isSaveSubmitting || disableInteractions}
        >
          <span
            className={`transition-transform duration-200 ${savePulseActive ? "scale-110" : "scale-100"}`}
          >
            <SaveIcon filled={isSaved} />
          </span>
          {isSaveSubmitting ? "Saving..." : isSaved ? "Saved" : "Save"}
        </button>

        {!isOwnerView ? (
          <button
            type="button"
            onClick={handleRequestClick}
            disabled={disableInteractions}
            className={`${buttonBase} border border-sky-400/25 bg-sky-400/10 text-sky-100 disabled:cursor-not-allowed disabled:opacity-60`}
          >
            Check Availability
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => {
            if (!disableInteractions) {
              router.push(showOnMapHref);
            }
          }}
          disabled={disableInteractions}
          className={`${buttonBase} border border-slate-700 bg-slate-800/70 text-slate-100 disabled:cursor-not-allowed disabled:opacity-60`}
        >
          Show on Map
        </button>

        {directionsHref ? (
          disableInteractions ? (
            <span
              className={`${buttonBase} cursor-not-allowed border border-blue-400/20 bg-blue-500/12 text-blue-100 opacity-60`}
              aria-disabled="true"
            >
              Get Directions
            </span>
          ) : (
            <a
              href={directionsHref}
              target="_blank"
              rel="noreferrer"
              className={`${buttonBase} border border-blue-400/20 bg-blue-500/12 text-blue-100`}
            >
              Get Directions
            </a>
          )
        ) : (
          <span
            className={`${buttonBase} cursor-not-allowed border border-slate-700 bg-slate-800/40 text-slate-500`}
            aria-disabled="true"
          >
            Get Directions
          </span>
        )}
      </div>

      {showPhoneOptions && !disableInteractions ? (
        <div className="flex flex-wrap gap-2.5 pl-1">
          {phoneOptions.map((option, index) => (
            <a
              key={option.href}
              href={option.href}
              className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold leading-none text-slate-100 transition-colors duration-200 hover:bg-white/10"
            >
              {index === 0 ? `Primary · ${option.label}` : option.label}
            </a>
          ))}
        </div>
      ) : null}

      {saveHint.isVisible && !disableInteractions ? (
        <OnboardingHint className="ml-1">
          Tap to save
        </OnboardingHint>
      ) : null}

      {saveError ? (
        <div
          className="rounded-2xl border border-rose-400/20 bg-rose-400/10 px-4 py-3.5 text-sm text-rose-100"
        >
          {saveError}
        </div>
      ) : null}

      {isRequestLockedOpen && !disableInteractions ? (
        <div className="rounded-3xl border border-white/10 bg-slate-950/85 p-4 shadow-2xl shadow-black/40 backdrop-blur-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-200">
            Pro requests
          </p>
          <h3 className="mt-2 text-lg font-semibold text-white">
            Upgrade to check availability
          </h3>
          <p className="mt-2 text-sm text-slate-300">
            {!isLoggedIn
              ? "Log in, then upgrade to send store requests."
              : "Pro lets you check stock, reserve items, and ask stores questions."}
          </p>

          <div className="mt-5 flex flex-wrap gap-2.5">
            {!isLoggedIn ? (
              <Link
                href={loginHref}
                className="rounded-full bg-white px-4 py-2.5 text-sm font-semibold leading-none text-slate-950 transition hover:bg-slate-200 active:scale-95"
              >
                Log In
              </Link>
            ) : (
              <Link
                href={upgradeHref}
                className="rounded-full bg-white px-4 py-2.5 text-sm font-semibold leading-none text-slate-950 transition hover:bg-slate-200 active:scale-95"
              >
                Upgrade Now
              </Link>
            )}
            <button
              type="button"
              onClick={() => setIsRequestLockedOpen(false)}
              className="rounded-full border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-semibold leading-none text-white transition hover:bg-white/10 active:scale-95"
            >
              Close
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
});

export default StoreActions;
