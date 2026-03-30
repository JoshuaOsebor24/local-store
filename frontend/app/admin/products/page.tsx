"use client";

import { useEffect, useState } from "react";
import {
  deleteAdminProduct,
  fetchAdminProducts,
  type AdminProduct,
} from "../../lib/admin";
import {
  AdminActionButton,
  AdminActionLink,
  AdminCell,
  AdminCellStack,
  AdminDataTable,
  AdminEmptyState,
  AdminNotice,
  AdminPageHeader,
  AdminPanel,
  AdminTableRow,
  formatAdminDate,
  formatVariantSummary,
} from "../components/AdminUi";

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyProductId, setBusyProductId] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    const loadProducts = async () => {
      try {
        setLoading(true);
        setError("");
        const nextProducts = await fetchAdminProducts({
          signal: controller.signal,
        });
        setProducts(nextProducts);
      } catch (loadError) {
        if (loadError instanceof DOMException && loadError.name === "AbortError") {
          return;
        }

        console.error("Admin products load failed", loadError);
        setError(loadError instanceof Error ? loadError.message : "Could not load products.");
      } finally {
        setLoading(false);
      }
    };

    loadProducts();

    return () => {
      controller.abort();
    };
  }, []);

  const handleDeleteProduct = async (product: AdminProduct) => {
    if (typeof window !== "undefined") {
      const shouldDelete = window.confirm(`Delete "${product.product_name}" from ${product.store_name}?`);

      if (!shouldDelete) {
        return;
      }
    }

    setBusyProductId(product.id);
    setError("");

    try {
      await deleteAdminProduct(product.id);
      setProducts((currentProducts) =>
        currentProducts.filter((currentProduct) => currentProduct.id !== product.id),
      );
    } catch (actionError) {
      console.error("Admin product delete failed", actionError);
      setError(actionError instanceof Error ? actionError.message : "Could not delete product.");
    } finally {
      setBusyProductId(null);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Catalog oversight"
        title="Products"
        description="Inspect every product across Neara stores, review variant pricing, and remove items when needed."
      />

      {error ? <AdminNotice tone="error">{error}</AdminNotice> : null}

      <AdminPanel
        title="Product catalog"
        description={
          loading
            ? "Loading products..."
            : `${products.length} product${products.length === 1 ? "" : "s"} found.`
        }
      >
        {!loading && products.length === 0 ? (
          <AdminEmptyState
            title="No products found"
            description="Products will appear here once stores begin adding inventory."
          />
        ) : (
          <AdminDataTable
            columns={["Product", "Store", "Price / variants", "Created", "Actions"]}
          >
            {products.map((product) => (
              <AdminTableRow key={product.id}>
                <AdminCell>
                  <AdminCellStack
                    title={product.product_name}
                    subtitle={`Product #${product.id}`}
                  />
                </AdminCell>
                <AdminCell muted>{product.store_name}</AdminCell>
                <AdminCell muted>{formatVariantSummary(product.variants)}</AdminCell>
                <AdminCell muted>{formatAdminDate(product.created_at)}</AdminCell>
                <AdminCell>
                  <div className="flex flex-wrap gap-2">
                    <AdminActionLink href={`/store/${product.store_id}`} label="View" />
                    <AdminActionButton
                      label="Delete"
                      tone="danger"
                      disabled={busyProductId === product.id}
                      onClick={() => handleDeleteProduct(product)}
                    />
                  </div>
                </AdminCell>
              </AdminTableRow>
            ))}
          </AdminDataTable>
        )}
      </AdminPanel>
    </div>
  );
}
