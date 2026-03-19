"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getApiBase } from "../lib/apiBase";

type SavedStore = {
  store_id: number;
  store_name: string;
  category?: string | null;
  address?: string | null;
  phone_number?: string | null;
};

export default function SavedStoresPage() {
  const apiBase = getApiBase();
  const [savedStores, setSavedStores] = useState<SavedStore[]>([]);
  const [message, setMessage] = useState("");

  const fetchSavedStores = useCallback(async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      setMessage("You need to log in first.");
      return;
    }

    try {
      const response = await fetch(`${apiBase}/saved-stores`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "Failed to load saved stores");
        return;
      }

      setSavedStores(data.savedStores || []);
    } catch {
      setMessage("Something went wrong");
    }
  }, [apiBase]);

  const removeSavedStore = async (storeId: number) => {
    const token = localStorage.getItem("token");

    if (!token) return;

    try {
      const response = await fetch(
        `${apiBase}/saved-stores/${storeId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "Failed to remove saved store");
        return;
      }

      setSavedStores((prev) =>
        prev.filter((store) => store.store_id !== storeId),
      );
    } catch {
      setMessage("Something went wrong");
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchSavedStores();
  }, [fetchSavedStores]);

  return (
    <main style={{ padding: "40px", fontFamily: "sans-serif" }}>
      <h1 style={{ fontSize: "32px", marginBottom: "20px" }}>Saved Stores</h1>

      {message && (
        <p style={{ marginBottom: "20px", color: "#555" }}>{message}</p>
      )}

      {savedStores.length === 0 && !message && <p>No saved stores yet.</p>}

      <div style={{ display: "grid", gap: "16px" }}>
        {savedStores.map((store) => (
          <div
            key={store.store_id}
            style={{
              border: "1px solid #ddd",
              borderRadius: "10px",
              padding: "20px",
              background: "white",
            }}
          >
            <Link
              href={`/store/${store.store_id}`}
              style={{
                textDecoration: "none",
                color: "black",
              }}
            >
              <h2 style={{ fontSize: "22px", marginBottom: "8px" }}>
                {store.store_name}
              </h2>
            </Link>

            <p style={{ color: "#666", marginBottom: "6px" }}>
              {store.category}
            </p>
            <p style={{ color: "#666", marginBottom: "6px" }}>
              {store.address}
            </p>
            <p style={{ color: "#666", marginBottom: "12px" }}>
              {store.phone_number}
            </p>

            <button
              onClick={() => removeSavedStore(store.store_id)}
              style={{
                padding: "10px 16px",
                background: "black",
                color: "white",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
              }}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
    </main>
  );
}
