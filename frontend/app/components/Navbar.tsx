"use client";

import Link from "next/link";
import { useAuthState } from "../lib/auth";
import { getAuthRoleCapabilities, getChatNavigationItem } from "../lib/roles";

export default function Navbar() {
  const authState = useAuthState();
  const roleCapabilities = getAuthRoleCapabilities(authState);
  const chatNavigationItem = getChatNavigationItem(roleCapabilities);
  const profileHref = roleCapabilities.isAuthenticated ? "/profile" : "/register";
  const settingsHref = profileHref === "/profile" ? "/profile?view=settings" : "/register";
  const myStoreHref = roleCapabilities.shouldShowMyStore && roleCapabilities.primaryStoreId
    ? `/store/${roleCapabilities.primaryStoreId}`
    : "/store-mode";

  return (
    <nav
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "16px 24px",
        borderBottom: "1px solid #ddd",
        background: "white",
      }}
    >
      <Link
        href="/"
        style={{
          fontWeight: "bold",
          fontSize: "20px",
          textDecoration: "none",
          color: "black",
        }}
      >
        Local Store
      </Link>

      <div style={{ display: "flex", gap: "16px" }}>
        <Link href={profileHref} style={{ textDecoration: "none", color: "black" }}>
          Profile
        </Link>
        {chatNavigationItem ? (
          <Link href={chatNavigationItem.href} style={{ textDecoration: "none", color: "black" }}>
            {chatNavigationItem.label}
          </Link>
        ) : null}
        {roleCapabilities.shouldShowMyStore ? (
          <Link href={myStoreHref} style={{ textDecoration: "none", color: "black" }}>
            My Store
          </Link>
        ) : null}
        <Link href="/saved-stores" style={{ textDecoration: "none", color: "black" }}>
          Saved Stores
        </Link>
        <Link href={settingsHref} style={{ textDecoration: "none", color: "black" }}>
          Settings
        </Link>
        <Link href="/help" style={{ textDecoration: "none", color: "black" }}>
          Help
        </Link>
      </div>
    </nav>
  );
}
