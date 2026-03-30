"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getApiBase } from "../lib/apiBase";
import { logout, useAuthState } from "../lib/auth";
import { logDevFailure, logDevInfo, logDevStart, logDevSuccess } from "../lib/devLogger";
import { fetchOwnerStores } from "../lib/ownerStore";
import { updateStoredUser } from "../lib/session";
import { isTestModeRouteDisabled, TestModeDisabledPage } from "../lib/testMode";

const LOGIN_REQUIRED_MESSAGE = "Please log in to continue.";

function StoreModePageContent() {
  const router = useRouter();
  const apiBase = getApiBase();
  const authState = useAuthState();
  const [message, setMessage] = useState("Checking your store access...");

  useEffect(() => {
    if (!authState.hydrated) {
      return;
    }

    const token = authState.token;
    const storedPrimaryStoreId = authState.user?.primary_store_id;

    if (!token) {
      setMessage(LOGIN_REQUIRED_MESSAGE);
      logDevInfo("store-mode", "redirecting to owner login", {
        reason: "missing-auth-token",
      });
      router.replace("/owner-login");
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const resolveStoreMode = async () => {
      try {
        logDevStart("store-mode", "resolve access", {
          requestUrl: `${apiBase}/stores/owner/me`,
          hasToken: Boolean(token),
        });
        const result = await fetchOwnerStores({
          apiBase,
          signal: controller.signal,
          token,
        });

        if (cancelled) {
          return;
        }

        if (result.status === "ok" && result.stores.length > 0) {
          const primaryStoreId = result.stores[0]?.id ?? null;

          updateStoredUser({
            isStoreOwner: true,
            primary_store_id: primaryStoreId,
          });

          logDevSuccess("store-mode", "resolve access", {
            requestUrl: `${apiBase}/stores/owner/me`,
            status: result.status,
            storeId: primaryStoreId,
          });
          router.replace(`/store/${primaryStoreId}`);
          return;
        }

        if (result.status === "no-store") {
          updateStoredUser({
            isStoreOwner: false,
            primary_store_id: null,
          });
          logDevSuccess("store-mode", "resolve access", {
            requestUrl: `${apiBase}/stores/owner/me`,
            status: result.status,
            storeCount: 0,
          });
          router.replace("/signup");
          return;
        }

        if (result.status === "unauthenticated") {
          setMessage(LOGIN_REQUIRED_MESSAGE);
          updateStoredUser({
            isStoreOwner: false,
            primary_store_id: null,
          });
          logDevInfo("store-mode", "resolve access unauthenticated", {
            requestUrl: `${apiBase}/stores/owner/me`,
            status: result.status,
          });
          logout();
          router.replace("/owner-login");
          return;
        }

        logDevInfo("store-mode", "resolve access fallback", {
          requestUrl: `${apiBase}/stores/owner/me`,
          status: result.status,
        });
        logout();
        router.replace("/owner-login");
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        logDevFailure("store-mode", "resolve access", error, {
          requestUrl: `${apiBase}/stores/owner/me`,
        });

        if (storedPrimaryStoreId !== undefined && storedPrimaryStoreId !== null) {
          setMessage("Reopening your store...");
          router.replace(`/store/${storedPrimaryStoreId}`);
          return;
        }

        setMessage("Couldn't verify your store access. Opening owner login...");
        window.setTimeout(() => {
          if (!cancelled) {
            router.replace("/owner-login");
          }
        }, 600);
      }
    };

    void resolveStoreMode();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [apiBase, authState.hydrated, authState.token, authState.user?.primary_store_id, router]);

  return (
    <main className="flex min-h-[100svh] items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.16),_transparent_28%),linear-gradient(180deg,_#020617_0%,_#0b1220_48%,_#020617_100%)] px-4 text-white">
      <div className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-300 backdrop-blur-xl">
        {message}
      </div>
    </main>
  );
}

export default function StoreModePage() {
  if (isTestModeRouteDisabled("store-mode")) {
    return <TestModeDisabledPage pageLabel="Store Mode" />;
  }

  return <StoreModePageContent />;
}
