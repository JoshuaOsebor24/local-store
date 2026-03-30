"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { fetchAdminStats } from "../../lib/admin";
import {
  readStoredToken,
  readStoredUser,
  SESSION_CHANGED_EVENT,
  updateStoredUser,
  type StoredUser,
} from "../../lib/session";

type AdminShellProps = {
  children: ReactNode;
};

type NavItem = {
  href: string;
  label: string;
  shortLabel: string;
};

const navItems: NavItem[] = [
  { href: "/admin", label: "Overview", shortLabel: "Overview" },
  { href: "/admin/users", label: "Users", shortLabel: "Users" },
  { href: "/admin/stores", label: "Stores", shortLabel: "Stores" },
  { href: "/admin/products", label: "Products", shortLabel: "Products" },
  { href: "/admin/chats", label: "Chats", shortLabel: "Chats" },
];

function isActiveRoute(pathname: string, href: string) {
  if (href === "/admin") {
    return pathname === href;
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

function GuardStateView({
  title,
  description,
  secondaryAction,
}: {
  title: string;
  description: string;
  secondaryAction?: ReactNode;
}) {
  return (
    <main className="min-h-[100svh] bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.14),_transparent_28%),linear-gradient(180deg,_#020617_0%,_#0b1220_52%,_#020617_100%)] px-4 py-6 text-white">
      <div className="mx-auto flex min-h-[calc(100svh-3rem)] max-w-xl items-center justify-center">
        <section className="w-full rounded-[30px] border border-white/10 bg-slate-900/72 p-6 shadow-[0_34px_90px_rgba(2,6,23,0.54)] backdrop-blur-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200">
            Neara Admin
          </p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white">{title}</h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">{description}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/"
              className="rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-slate-200 active:scale-[0.98]"
            >
              Back to Neara
            </Link>
            {secondaryAction}
          </div>
        </section>
      </div>
    </main>
  );
}

export default function AdminShell({ children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [user, setUser] = useState<StoredUser | null>(null);
  const [guardState, setGuardState] = useState<"checking" | "guest" | "forbidden" | "allowed">(
    "checking",
  );

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const syncSession = () => {
      const token = readStoredToken();
      const nextUser = readStoredUser();

      setUser(nextUser);

      if (!token) {
        setGuardState("guest");
        return;
      }

      setGuardState(nextUser?.isAdmin ? "allowed" : "forbidden");
    };

    syncSession();

    const handleStorage = (event: StorageEvent) => {
      if (event.key && event.key !== "token" && event.key !== "user") {
        return;
      }

      syncSession();
    };

    const handleSessionChanged = () => {
      syncSession();
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener(SESSION_CHANGED_EVENT, handleSessionChanged);

    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(SESSION_CHANGED_EVENT, handleSessionChanged);
    };
  }, []);

  useEffect(() => {
    if (guardState !== "guest") {
      return;
    }

    const returnTo = pathname || "/admin";
    router.replace(`/login?returnTo=${encodeURIComponent(returnTo)}`);
  }, [guardState, pathname, router]);

  useEffect(() => {
    if (guardState !== "forbidden") {
      return;
    }

    const token = readStoredToken();

    if (!token) {
      return;
    }

    const controller = new AbortController();

    const probeAdminAccess = async () => {
      try {
        await fetchAdminStats({
          signal: controller.signal,
          token,
        });

        const nextUser =
          updateStoredUser({ isAdmin: true }) ||
          ({
            ...(readStoredUser() || {}),
            isAdmin: true,
            is_admin: true,
          } satisfies StoredUser);

        setUser(nextUser);
        setGuardState("allowed");
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
      }
    };

    probeAdminAccess();

    return () => {
      controller.abort();
    };
  }, [guardState]);

  const currentPath = pathname || "/admin";
  const activeLabel = useMemo(() => {
    return navItems.find((item) => isActiveRoute(currentPath, item.href))?.label || "Overview";
  }, [currentPath]);

  if (guardState === "checking" || guardState === "guest") {
    return (
      <GuardStateView
        title="Checking admin access"
        description="Neara is verifying your session and admin permissions."
      />
    );
  }

  if (guardState === "forbidden") {
    return (
      <GuardStateView
        title="Admin access required"
        description="This route is protected. Sign in with an admin-enabled Neara account to open the dashboard."
      />
    );
  }

  return (
    <div className="min-h-[100svh] bg-[radial-gradient(circle_at_top_left,_rgba(56,189,248,0.16),_transparent_30%),radial-gradient(circle_at_bottom_right,_rgba(59,130,246,0.12),_transparent_34%),linear-gradient(180deg,_#020617_0%,_#071120_42%,_#020617_100%)] text-white">
      <div className="mx-auto flex min-h-[100svh] w-full max-w-[1600px] flex-col lg:flex-row">
        <aside className="hidden w-[280px] border-r border-white/8 bg-slate-950/46 px-5 py-6 backdrop-blur-xl lg:flex lg:flex-col">
          <div className="rounded-[28px] border border-white/10 bg-white/[0.05] p-5 shadow-[0_24px_60px_rgba(2,6,23,0.42)]">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200">
              Neara Admin
            </p>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white">
              System dashboard
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              Monitor users, stores, products, and request activity across Neara.
            </p>
          </div>

          <div className="mt-6 space-y-2">
            {navItems.map((item) => {
              const active = isActiveRoute(currentPath, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm font-semibold transition ${
                    active
                      ? "border-sky-400/30 bg-sky-400/12 text-sky-100 shadow-[0_16px_40px_rgba(14,165,233,0.14)]"
                      : "border-white/8 bg-white/[0.03] text-slate-300 hover:border-white/16 hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="text-xs uppercase tracking-[0.16em] text-slate-400">
                    {item.shortLabel}
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="mt-auto rounded-[28px] border border-white/10 bg-white/[0.04] p-5">
            <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Signed in</p>
            <p className="mt-2 text-lg font-semibold text-white">{user?.name || "Admin"}</p>
            <p className="mt-1 text-sm text-slate-300">{user?.email || "No email"}</p>
            <Link
              href="/profile"
              className="mt-4 inline-flex rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98]"
            >
              Profile
            </Link>
          </div>
        </aside>

        <div className="flex min-h-[100svh] min-w-0 flex-1 flex-col">
          <header className="border-b border-white/8 bg-slate-950/28 px-4 py-4 backdrop-blur-xl sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4 lg:hidden">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-sky-200">
                    Neara Admin
                  </p>
                  <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
                    {activeLabel}
                  </h1>
                </div>
              </div>

              <nav className="flex gap-2 overflow-x-auto pb-1">
                {navItems.map((item) => {
                  const active = isActiveRoute(currentPath, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold transition ${
                        active
                          ? "border-sky-400/30 bg-sky-400/12 text-sky-100"
                          : "border-white/10 bg-white/5 text-slate-300"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="hidden items-center justify-between gap-4 lg:flex">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-400">
                  Active section
                </p>
                <p className="mt-1 text-lg font-semibold text-white">{activeLabel}</p>
              </div>
              <Link
                href="/"
                className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.98]"
              >
                Back to app
              </Link>
            </div>
          </header>

          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
