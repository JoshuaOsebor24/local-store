"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import ChatWorkspace from "./ChatWorkspace";
import { useAuthState } from "../lib/auth";
import { APP_MESSAGES } from "../lib/messages";
import { getMessagingPageAccess, getAuthRoleCapabilities, type MessagingMode } from "../lib/roles";

export default function MessagingPageRoute({
  mode,
}: {
  mode: MessagingMode;
}) {
  const router = useRouter();
  const authState = useAuthState();
  const roleCapabilities = getAuthRoleCapabilities(authState);
  const access = getMessagingPageAccess(roleCapabilities, mode);

  useEffect(() => {
    if (!authState.hydrated || access.allowed || !access.lockedHref) {
      return;
    }

    router.replace(access.lockedHref);
  }, [access.allowed, access.lockedHref, authState.hydrated, router]);

  if (!authState.hydrated || (!access.allowed && access.lockedHref)) {
    return (
      <main className="min-h-[100svh] bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.16),_transparent_28%),linear-gradient(180deg,_#020617_0%,_#0f172a_45%,_#020617_100%)] text-white">
        <div className="mx-auto flex min-h-[100svh] w-full max-w-xl items-center justify-center px-4 py-8">
          <div className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-300 backdrop-blur-xl">
            {APP_MESSAGES.loading}
          </div>
        </div>
      </main>
    );
  }

  return <ChatWorkspace mode={mode} />;
}
