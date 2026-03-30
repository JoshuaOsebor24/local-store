"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import BackButton from "./BackButton";
import { buttonClassName } from "./Button";
import { useAuthState } from "../lib/auth";
import { APP_MESSAGES } from "../lib/messages";
import { getAuthRoleCapabilities, getMessagingPageAccess, type MessagingMode } from "../lib/roles";

export default function LockedMessagingPage({
  mode,
  message,
  title,
  showActions,
}: {
  mode: MessagingMode;
  message: string;
  title: string;
  showActions: boolean;
}) {
  const router = useRouter();
  const authState = useAuthState();
  const roleCapabilities = getAuthRoleCapabilities(authState);
  const access = getMessagingPageAccess(roleCapabilities, mode);
  const liveHref = mode === "owner" ? "/store/chats" : "/chats";
  const upgradeHref = `/upgrade?returnTo=${encodeURIComponent(liveHref)}`;

  useEffect(() => {
    if (authState.hydrated && access.allowed) {
      router.replace(liveHref);
    }
  }, [access.allowed, authState.hydrated, liveHref, router]);

  if (!authState.hydrated) {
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

  if (access.allowed) {
    return null;
  }

  return (
    <main className="min-h-[100svh] bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.16),_transparent_28%),linear-gradient(180deg,_#020617_0%,_#0f172a_45%,_#020617_100%)] px-4 py-8 text-white">
      <div className="mx-auto flex min-h-[calc(100svh-4rem)] w-full max-w-lg flex-col">
        <header className="mb-5 flex items-center">
          <BackButton
            fallbackHref="/profile"
            className={buttonClassName({
              variant: "secondary",
              className: "rounded-full px-5 py-3 text-sm font-semibold",
            })}
          >
            ← Back
          </BackButton>
        </header>

        <section className="my-auto w-full rounded-[32px] border border-white/10 bg-white/[0.06] p-6 shadow-[0_30px_80px_rgba(2,6,23,0.52)] backdrop-blur-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-200">
            Neara Chat
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white">{title}</h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">{message}</p>

          {showActions ? (
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href={upgradeHref}
                className={buttonClassName({
                  className: "rounded-full px-5 py-3 text-sm font-semibold",
                })}
              >
                Upgrade
              </Link>
              <BackButton
                fallbackHref="/profile"
                className={buttonClassName({
                  variant: "secondary",
                  className: "rounded-full px-5 py-3 text-sm font-semibold",
                })}
              >
                Go back
              </BackButton>
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
