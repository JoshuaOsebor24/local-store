"use client";

import { useEffect } from "react";

import { getApiBase } from "../lib/apiBase";

export default function AppStartupDebug() {
  useEffect(() => {
    console.log("[runtime-api] app startup", {
      envApiUrl: process.env.NEXT_PUBLIC_API_URL || null,
      resolvedApiBase: getApiBase(),
    });
  }, []);

  return null;
}
