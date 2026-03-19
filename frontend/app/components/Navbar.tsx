"use client";

import Link from "next/link";

export default function Navbar() {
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
        <Link href="/" style={{ textDecoration: "none", color: "black" }}>
          Home
        </Link>
        <Link href="/login" style={{ textDecoration: "none", color: "black" }}>
          Login
        </Link>
        <Link href="/signup" style={{ textDecoration: "none", color: "black" }}>
          Signup
        </Link>
        <Link href="/saved" style={{ textDecoration: "none", color: "black" }}>
          Saved
        </Link>
        <Link
          href="/dashboard"
          style={{ textDecoration: "none", color: "black" }}
        >
          Dashboard
        </Link>
      </div>
    </nav>
  );
}
