"use client";

import { useEffect, useState } from "react";
import {
  deleteAdminStore,
  fetchAdminStores,
  updateAdminStoreStatus,
  updateAdminStoreVerification,
  type AdminStore,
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
  AdminStatusPill,
  AdminTableRow,
  formatAdminDate,
} from "../components/AdminUi";

export default function AdminStoresPage() {
  const [stores, setStores] = useState<AdminStore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    const loadStores = async () => {
      try {
        setLoading(true);
        setError("");
        const nextStores = await fetchAdminStores({
          signal: controller.signal,
        });
        setStores(nextStores);
      } catch (loadError) {
        if (loadError instanceof DOMException && loadError.name === "AbortError") {
          return;
        }

        console.error("Admin stores load failed", loadError);
        setError(loadError instanceof Error ? loadError.message : "Could not load stores.");
      } finally {
        setLoading(false);
      }
    };

    loadStores();

    return () => {
      controller.abort();
    };
  }, []);

  const updateStoreInState = (storeId: number, patch: Partial<AdminStore> | null) => {
    if (!patch) {
      return;
    }

    setStores((currentStores) =>
      currentStores.map((store) =>
        store.id === storeId
          ? {
              ...store,
              ...patch,
            }
          : store,
      ),
    );
  };

  const handleToggleVerification = async (store: AdminStore) => {
    const nextVerified = !store.verified;
    setBusyKey(`verify-${store.id}`);
    setError("");

    try {
      const updatedStore = await updateAdminStoreVerification(store.id, nextVerified);
      updateStoreInState(store.id, updatedStore);
    } catch (actionError) {
      console.error("Admin store verification update failed", actionError);
      setError(
        actionError instanceof Error ? actionError.message : "Could not update store verification.",
      );
    } finally {
      setBusyKey("");
    }
  };

  const handleToggleSuspension = async (store: AdminStore) => {
    const nextSuspended = !store.is_suspended;
    setBusyKey(`status-${store.id}`);
    setError("");

    try {
      const updatedStore = await updateAdminStoreStatus(store.id, nextSuspended);
      updateStoreInState(store.id, updatedStore);
    } catch (actionError) {
      console.error("Admin store status update failed", actionError);
      setError(actionError instanceof Error ? actionError.message : "Could not update store status.");
    } finally {
      setBusyKey("");
    }
  };

  const handleDeleteStore = async (store: AdminStore) => {
    if (typeof window !== "undefined") {
      const shouldDelete = window.confirm(
        `Delete "${store.store_name}" entirely? This also removes its products, chats, saved-store links, and related records.`,
      );

      if (!shouldDelete) {
        return;
      }
    }

    setBusyKey(`delete-${store.id}`);
    setError("");

    try {
      await deleteAdminStore(store.id);
      setStores((currentStores) =>
        currentStores.filter((currentStore) => currentStore.id !== store.id),
      );
    } catch (actionError) {
      console.error("Admin store delete failed", actionError);
      setError(actionError instanceof Error ? actionError.message : "Could not delete store.");
    } finally {
      setBusyKey("");
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Store oversight"
        title="Stores"
        description="Review ownership, verification, suspension state, and product count for every store on Neara."
      />

      {error ? <AdminNotice tone="error">{error}</AdminNotice> : null}

      <AdminPanel
        title="Store directory"
        description={
          loading ? "Loading stores..." : `${stores.length} store${stores.length === 1 ? "" : "s"} found.`
        }
      >
        {!loading && stores.length === 0 ? (
          <AdminEmptyState
            title="No stores found"
            description="Store accounts will appear here once owners register."
          />
        ) : (
          <AdminDataTable
            columns={["Store", "Owner", "Category", "Status", "Products", "Actions"]}
          >
            {stores.map((store) => (
              <AdminTableRow key={store.id}>
                <AdminCell>
                  <AdminCellStack
                    title={store.store_name}
                    subtitle={`Created ${formatAdminDate(store.created_at)}`}
                  />
                </AdminCell>
                <AdminCell muted>
                  <AdminCellStack
                    title={store.owner_name || "No owner"}
                    subtitle={store.owner_email || "No email"}
                  />
                </AdminCell>
                <AdminCell muted>{store.category || "Uncategorized"}</AdminCell>
                <AdminCell>
                  <div className="flex flex-wrap gap-2">
                    <AdminStatusPill tone={store.verified ? "success" : "warning"}>
                      {store.verified ? "Verified" : "Pending"}
                    </AdminStatusPill>
                    <AdminStatusPill tone={store.is_suspended ? "danger" : "neutral"}>
                      {store.is_suspended ? "Suspended" : "Active"}
                    </AdminStatusPill>
                  </div>
                </AdminCell>
                <AdminCell>{String(store.product_count)}</AdminCell>
                <AdminCell>
                  <div className="flex flex-wrap gap-2">
                    <AdminActionLink href={`/store/${store.id}`} label="View store" />
                    <AdminActionButton
                      label={store.verified ? "Unverify" : "Verify"}
                      tone="info"
                      disabled={busyKey === `verify-${store.id}`}
                      onClick={() => handleToggleVerification(store)}
                    />
                    <AdminActionButton
                      label={store.is_suspended ? "Restore" : "Suspend"}
                      tone={store.is_suspended ? "neutral" : "danger"}
                      disabled={busyKey === `status-${store.id}`}
                      onClick={() => handleToggleSuspension(store)}
                    />
                    <AdminActionButton
                      label="Delete"
                      tone="danger"
                      disabled={busyKey === `delete-${store.id}`}
                      onClick={() => handleDeleteStore(store)}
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
