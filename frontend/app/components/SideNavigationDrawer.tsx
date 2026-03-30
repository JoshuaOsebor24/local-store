"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { getChatNavigationItem } from "../lib/roles";

type SideNavigationDrawerProps = {
  isOpen: boolean;
  profileHref: string;
  isAuthenticated?: boolean;
  isStoreOwner?: boolean;
  myStoreHref?: string | null;
  userName?: string | null;
  isPro?: boolean;
  hasUnreadMessages?: boolean;
  onClose: () => void;
  onSettings: () => void;
};

type ActionItem = {
  label: string;
  icon: ReactNode;
  onClick?: () => void;
  href?: string;
  external?: boolean;
  showBadge?: boolean;
};

function NavIcon({
  kind,
}: {
  kind: "profile" | "store" | "saved" | "settings" | "help" | "chat";
}) {
  if (kind === "profile") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.9"
          d="M15.75 7.5a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.5 19.125a7.5 7.5 0 0115 0"
        />
      </svg>
    );
  }

  if (kind === "store") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.9"
          d="M3.75 9.75 5.25 5.25h13.5l1.5 4.5M5.25 9.75h13.5v8.25a.75.75 0 01-.75.75H6a.75.75 0 01-.75-.75V9.75Zm4.5 3h4.5"
        />
      </svg>
    );
  }

  if (kind === "saved") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.9"
          d="M6.75 4.75h10.5a.75.75 0 0 1 .75.75v14.02a.25.25 0 0 1-.4.2L12 15.5l-5.6 4.22a.25.25 0 0 1-.4-.2V5.5a.75.75 0 0 1 .75-.75Z"
        />
      </svg>
    );
  }

  if (kind === "chat") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.9"
          d="M7.5 19.5 9.4 17.2a1 1 0 0 1 .78-.36h6.32A2.5 2.5 0 0 0 19 14.34V7.5A2.5 2.5 0 0 0 16.5 5h-9A2.5 2.5 0 0 0 5 7.5v6.84a2.5 2.5 0 0 0 2.5 2.5Z"
        />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" d="M8.25 9.75h7.5M8.25 13.25H13.5" />
      </svg>
    );
  }

  if (kind === "settings") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.9"
          d="M4.5 6.75h6m3 0h6M4.5 17.25h9m3 0h3.75M9 6.75a2.25 2.25 0 104.5 0M12 17.25a2.25 2.25 0 104.5 0"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.9"
        d="M12 17.25h.008v.008H12v-.008zM9.173 9.173a4 4 0 115.654 5.654c-.605.605-1.154 1.154-1.522 1.923M12 17.25v.75"
      />
    </svg>
  );
}

function DrawerItem({
  item,
  onClose,
}: {
  item: ActionItem;
  onClose: () => void;
}) {
  const className =
    "flex min-h-[60px] w-full items-center gap-3.5 rounded-[22px] border border-white/6 bg-white/[0.03] px-4 py-3 text-left shadow-[0_14px_34px_rgba(0,0,0,0.18)] transition duration-300 hover:border-blue-400/20 hover:bg-blue-500/[0.08] active:scale-[0.98]";

  const content = (
    <>
      <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-white/[0.06] text-slate-100 ring-1 ring-white/8">
        {item.icon}
      </span>
      <span className="min-w-0 flex-1 text-left text-[15px] font-semibold leading-6 text-white">
        {item.label}
      </span>
      {item.showBadge ? (
        <span className="h-2.5 w-2.5 rounded-full bg-red-500" aria-hidden="true" />
      ) : null}
    </>
  );

  if (item.href) {
    if (item.external) {
      return (
        <a href={item.href} onClick={onClose} className={className}>
          {content}
        </a>
      );
    }

    return (
      <Link href={item.href} onClick={onClose} className={className}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        onClose();
        item.onClick?.();
      }}
      className={className}
    >
      {content}
    </button>
  );
}

export default function SideNavigationDrawer({
  isOpen,
  profileHref,
  isAuthenticated = false,
  isStoreOwner = false,
  myStoreHref,
  userName,
  isPro = false,
  hasUnreadMessages = false,
  onClose,
  onSettings,
}: SideNavigationDrawerProps) {
  const drawerRef = useRef<HTMLElement | null>(null);
  const gestureRef = useRef({
    startX: 0,
    startY: 0,
    locked: false,
    swiping: false,
  });
  const [dragOffset, setDragOffset] = useState(0);
  const chatNavigationItem = getChatNavigationItem({
    isAuthenticated,
    isPro,
    isStoreOwner,
  });
  const menuItems: ActionItem[] = isStoreOwner
    ? [
        {
          label: "Profile",
          icon: <NavIcon kind="profile" />,
          href: profileHref,
        },
        {
          label: "My Store",
          icon: <NavIcon kind="store" />,
          href: myStoreHref || "/store-mode",
        },
        {
          label: chatNavigationItem?.label || "Inbox",
          icon: <NavIcon kind="chat" />,
          href: chatNavigationItem?.href || "/store/chats",
          showBadge: hasUnreadMessages,
        },
        {
          label: "Saved Stores",
          icon: <NavIcon kind="saved" />,
          href: "/saved-stores",
        },
        {
          label: "Help",
          icon: <NavIcon kind="help" />,
          href: "/help",
        },
        {
          label: "Settings",
          icon: <NavIcon kind="settings" />,
          onClick: onSettings,
        },
      ]
    : [
        {
          label: "Profile",
          icon: <NavIcon kind="profile" />,
          href: profileHref,
        },
        ...(chatNavigationItem
          ? [{
              label: chatNavigationItem.label,
              icon: <NavIcon kind="chat" />,
              href: chatNavigationItem.href,
              showBadge: hasUnreadMessages,
            }]
          : []),
        {
          label: "Saved Stores",
          icon: <NavIcon kind="saved" />,
          href: "/saved-stores",
        },
        {
          label: "Help",
          icon: <NavIcon kind="help" />,
          href: "/help",
        },
        {
          label: "Settings",
          icon: <NavIcon kind="settings" />,
          onClick: onSettings,
        },
      ];

  const resetGesture = () => {
    gestureRef.current = {
      startX: 0,
      startY: 0,
      locked: false,
      swiping: false,
    };
  };

  const handleClose = () => {
    setDragOffset(0);
    resetGesture();
    onClose();
  };

  const handleTouchStart = (event: React.TouchEvent<HTMLElement>) => {
    if (!isOpen || event.touches.length !== 1) return;

    const touch = event.touches[0];
    gestureRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      locked: false,
      swiping: false,
    };
    setDragOffset(0);
  };

  const handleTouchMove = (event: React.TouchEvent<HTMLElement>) => {
    if (!isOpen || event.touches.length !== 1) return;

    const touch = event.touches[0];
    const deltaX = touch.clientX - gestureRef.current.startX;
    const deltaY = touch.clientY - gestureRef.current.startY;

    if (!gestureRef.current.locked) {
      if (Math.abs(deltaX) < 8 && Math.abs(deltaY) < 8) {
        return;
      }

      gestureRef.current.locked = true;
      gestureRef.current.swiping =
        Math.abs(deltaX) > Math.abs(deltaY) && deltaX < 0;
    }

    if (!gestureRef.current.swiping) {
      return;
    }

    const drawerWidth = drawerRef.current?.offsetWidth ?? 0;
    const boundedOffset = Math.max(deltaX, -drawerWidth);
    setDragOffset(boundedOffset);
    event.preventDefault();
  };

  const handleTouchEnd = () => {
    if (!gestureRef.current.swiping) {
      resetGesture();
      setDragOffset(0);
      return;
    }

    const drawerWidth = drawerRef.current?.offsetWidth ?? 0;
    const shouldClose = Math.abs(dragOffset) > drawerWidth * 0.24;

    resetGesture();
    setDragOffset(0);

    if (shouldClose) {
      handleClose();
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 transition-opacity duration-300 ${
        isOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
      }`}
      aria-hidden={!isOpen}
    >
      <button
        type="button"
        aria-label="Close menu"
        onClick={handleClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
      />

      <aside
        id="home-side-drawer"
        ref={drawerRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        className={`absolute inset-y-0 left-0 flex h-[100dvh] w-[82vw] max-w-[360px] flex-col overflow-y-auto border-r border-white/10 bg-[#020817]/96 px-5 pb-9 pt-[max(env(safe-area-inset-top),20px)] shadow-[0_26px_80px_rgba(0,0,0,0.48)] backdrop-blur-xl transition-transform duration-300 ease-in-out ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        style={{
          transform: isOpen ? `translateX(${dragOffset}px)` : "translateX(-100%)",
        }}
      >
        <div className="border-b border-white/8 pb-6">
          <span className="inline-flex rounded-full border border-blue-400/20 bg-blue-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-blue-100">
            Neara
          </span>
          <div className="mt-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              Account
            </p>
            <div className="mt-2 flex items-center gap-2">
              <p className="truncate text-lg font-semibold text-white">
                {userName || "Guest"}
              </p>
              {isPro ? (
                <span className="inline-flex flex-shrink-0 rounded-full border border-emerald-300/25 bg-emerald-400/12 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-100">
                  Pro
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <nav className="mt-7 space-y-3">
          {menuItems.map((item) => (
            <DrawerItem key={item.label} item={item} onClose={handleClose} />
          ))}
        </nav>

        {!isStoreOwner ? (
          <div className="mt-auto border-t border-white/8 pt-7">
            <Link
              href="/store-mode"
              onClick={handleClose}
              className="block w-full rounded-full bg-white px-5 py-4 text-center text-[15px] font-semibold leading-none text-slate-950 shadow-[0_24px_60px_rgba(255,255,255,0.12)] transition duration-300 hover:bg-slate-100 active:scale-[0.98]"
            >
              Store Mode
            </Link>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
