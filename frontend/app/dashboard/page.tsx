"use client";

import { useCallback, useEffect, useState } from "react";
import { getApiBase } from "../lib/apiBase";

type Store = {
  id: number;
  store_name: string;
  category?: string | null;
  address?: string | null;
  subscription_tier?: number | null;
};

export default function DashboardPage() {
  const apiBase = getApiBase();
  const [stores, setStores] = useState<Store[]>([]);
  const [message, setMessage] = useState("");
  const [storeName, setStoreName] = useState("");
  const [category, setCategory] = useState("");

  const [variantInputs, setVariantInputs] = useState<
    Record<
      number,
      {
        product_id: string;
        variant_name: string;
        price: string;
        stock_quantity: string;
        in_stock: boolean;
      }
    >
  >({});

  const fetchOwnerStores = useCallback(async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      setMessage("You need to log in first.");
      return;
    }

    try {
      const response = await fetch(`${apiBase}/stores/owner/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "Failed to fetch stores");
        return;
      }

      setStores(data.stores || []);
    } catch {
      setMessage("Something went wrong");
    }
  }, [apiBase]);

  const createStore = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      setMessage("You need to log in first.");
      return;
    }

    try {
      const response = await fetch(`${apiBase}/stores`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          store_name: storeName,
          category,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "Failed to create store");
        return;
      }

      setMessage("Store created successfully");
      setStoreName("");
      setCategory("");
      fetchOwnerStores();
    } catch {
      setMessage("Something went wrong");
    }
  };

  const handleVariantInputChange = (
    storeId: number,
    field:
      | "product_id"
      | "variant_name"
      | "price"
      | "stock_quantity"
      | "in_stock",
    value: string | boolean,
  ) => {
    setVariantInputs((prev) => ({
      ...prev,
      [storeId]: {
        product_id: prev[storeId]?.product_id || "",
        variant_name: prev[storeId]?.variant_name || "",
        price: prev[storeId]?.price || "",
        stock_quantity: prev[storeId]?.stock_quantity || "",
        in_stock: prev[storeId]?.in_stock ?? true,
        [field]: value,
      },
    }));
  };

  const addVariant = async (storeId: number) => {
    const token = localStorage.getItem("token");

    if (!token) {
      setMessage("You need to log in first.");
      return;
    }

    const currentInput = variantInputs[storeId];

    if (
      !currentInput?.product_id ||
      !currentInput?.variant_name ||
      !currentInput?.price
    ) {
      setMessage("Product ID, variant name, and price are required");
      return;
    }

    try {
      const response = await fetch(`${apiBase}/variants`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          product_id: Number(currentInput.product_id),
          variant_name: currentInput.variant_name,
          price: Number(currentInput.price),
          stock_quantity: currentInput.stock_quantity
            ? Number(currentInput.stock_quantity)
            : 0,
          in_stock: currentInput.in_stock,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "Failed to add variant");
        return;
      }

      setMessage(
        `Variant added successfully to product ${currentInput.product_id}`,
      );

      setVariantInputs((prev) => ({
        ...prev,
        [storeId]: {
          product_id: "",
          variant_name: "",
          price: "",
          stock_quantity: "",
          in_stock: true,
        },
      }));
    } catch {
      setMessage("Something went wrong");
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchOwnerStores();
  }, [fetchOwnerStores]);

  return (
    <main style={{ padding: "40px", fontFamily: "sans-serif" }}>
      <h1 style={{ fontSize: "32px", marginBottom: "20px" }}>
        Owner Dashboard
      </h1>

      {message && (
        <p style={{ marginBottom: "20px", color: "#444" }}>{message}</p>
      )}

      <div
        style={{
          border: "1px solid #ddd",
          borderRadius: "10px",
          padding: "20px",
          marginBottom: "30px",
          background: "white",
          maxWidth: "500px",
        }}
      >
        <h2 style={{ fontSize: "22px", marginBottom: "16px" }}>
          Create New Store
        </h2>

        <input
          type="text"
          placeholder="Store name"
          value={storeName}
          onChange={(e) => setStoreName(e.target.value)}
          style={{
            width: "100%",
            padding: "12px",
            marginBottom: "12px",
            border: "1px solid #ddd",
            borderRadius: "8px",
          }}
        />

        <input
          type="text"
          placeholder="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          style={{
            width: "100%",
            padding: "12px",
            marginBottom: "12px",
            border: "1px solid #ddd",
            borderRadius: "8px",
          }}
        />

        <button
          onClick={createStore}
          style={{
            padding: "12px 20px",
            background: "black",
            color: "white",
            border: "none",
            borderRadius: "8px",
            cursor: "pointer",
          }}
        >
          Create Store
        </button>
      </div>

      <h2 style={{ fontSize: "24px", marginBottom: "16px" }}>My Stores</h2>

      <div style={{ display: "grid", gap: "16px" }}>
        {stores.map((store) => (
          <div
            key={store.id}
            style={{
              border: "1px solid #ddd",
              borderRadius: "10px",
              padding: "20px",
              background: "white",
            }}
          >
            <h3 style={{ fontSize: "22px", marginBottom: "8px" }}>
              {store.store_name}
            </h3>
            <p style={{ color: "#666", marginBottom: "6px" }}>
              {store.category}
            </p>
            <p style={{ color: "#666", marginBottom: "6px" }}>
              {store.address}
            </p>
            <p style={{ color: "#666", marginBottom: "16px" }}>
              Tier: {store.subscription_tier}
            </p>

            <div
              style={{
                borderTop: "1px solid #eee",
                paddingTop: "16px",
                marginTop: "10px",
              }}
            >
              <h4 style={{ fontSize: "18px", marginBottom: "12px" }}>
                Add Variant
              </h4>

              <input
                type="number"
                placeholder="Product ID"
                value={variantInputs[store.id]?.product_id || ""}
                onChange={(e) =>
                  handleVariantInputChange(
                    store.id,
                    "product_id",
                    e.target.value,
                  )
                }
                style={{
                  width: "100%",
                  padding: "12px",
                  marginBottom: "12px",
                  border: "1px solid #ddd",
                  borderRadius: "8px",
                }}
              />

              <input
                type="text"
                placeholder="Variant name"
                value={variantInputs[store.id]?.variant_name || ""}
                onChange={(e) =>
                  handleVariantInputChange(
                    store.id,
                    "variant_name",
                    e.target.value,
                  )
                }
                style={{
                  width: "100%",
                  padding: "12px",
                  marginBottom: "12px",
                  border: "1px solid #ddd",
                  borderRadius: "8px",
                }}
              />

              <input
                type="number"
                placeholder="Price"
                value={variantInputs[store.id]?.price || ""}
                onChange={(e) =>
                  handleVariantInputChange(store.id, "price", e.target.value)
                }
                style={{
                  width: "100%",
                  padding: "12px",
                  marginBottom: "12px",
                  border: "1px solid #ddd",
                  borderRadius: "8px",
                }}
              />

              <input
                type="number"
                placeholder="Stock quantity"
                value={variantInputs[store.id]?.stock_quantity || ""}
                onChange={(e) =>
                  handleVariantInputChange(
                    store.id,
                    "stock_quantity",
                    e.target.value,
                  )
                }
                style={{
                  width: "100%",
                  padding: "12px",
                  marginBottom: "12px",
                  border: "1px solid #ddd",
                  borderRadius: "8px",
                }}
              />

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  marginBottom: "12px",
                }}
              >
                <input
                  type="checkbox"
                  checked={variantInputs[store.id]?.in_stock ?? true}
                  onChange={(e) =>
                    handleVariantInputChange(
                      store.id,
                      "in_stock",
                      e.target.checked,
                    )
                  }
                />
                In Stock
              </label>

              <button
                onClick={() => addVariant(store.id)}
                style={{
                  padding: "10px 16px",
                  background: "black",
                  color: "white",
                  border: "none",
                  borderRadius: "8px",
                  cursor: "pointer",
                }}
              >
                Add Variant
              </button>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
