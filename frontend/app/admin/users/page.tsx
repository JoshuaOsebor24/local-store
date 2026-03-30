"use client";

import { useEffect, useState } from "react";
import { fetchAdminUsers, type AdminUser } from "../../lib/admin";
import {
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

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    const loadUsers = async () => {
      try {
        setLoading(true);
        setError("");
        const nextUsers = await fetchAdminUsers({
          signal: controller.signal,
        });
        setUsers(nextUsers);
      } catch (loadError) {
        if (loadError instanceof DOMException && loadError.name === "AbortError") {
          return;
        }

        console.error("Admin users load failed", loadError);
        setError(loadError instanceof Error ? loadError.message : "Could not load users.");
      } finally {
        setLoading(false);
      }
    };

    loadUsers();

    return () => {
      controller.abort();
    };
  }, []);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Accounts"
        title="Users"
        description="View every Neara account with role, Pro status, and signup date."
      />

      {error ? <AdminNotice tone="error">{error}</AdminNotice> : null}

      <AdminPanel
        title="User directory"
        description={
          loading ? "Loading users..." : `${users.length} account${users.length === 1 ? "" : "s"} found.`
        }
      >
        {!loading && users.length === 0 ? (
          <AdminEmptyState
            title="No users found"
            description="User accounts will appear here once people register."
          />
        ) : (
          <AdminDataTable columns={["Name", "Email", "Role", "Pro", "Created"]}>
            {users.map((user) => (
              <AdminTableRow key={user.id}>
                <AdminCell>
                  <AdminCellStack
                    title={user.name || "Unknown user"}
                    subtitle={user.is_admin ? "Admin-enabled account" : `User #${user.id}`}
                  />
                </AdminCell>
                <AdminCell muted>{user.email}</AdminCell>
                <AdminCell>
                  <AdminStatusPill tone={user.is_admin ? "info" : user.role === "store_owner" ? "warning" : "neutral"}>
                    {user.role === "store_owner"
                      ? "Store Owner"
                      : user.role === "admin"
                        ? "Admin"
                        : "User"}
                  </AdminStatusPill>
                </AdminCell>
                <AdminCell>
                  <AdminStatusPill tone={user.premium_status ? "success" : "neutral"}>
                    {user.premium_status ? "Pro" : "Free"}
                  </AdminStatusPill>
                </AdminCell>
                <AdminCell muted>{formatAdminDate(user.created_at)}</AdminCell>
              </AdminTableRow>
            ))}
          </AdminDataTable>
        )}
      </AdminPanel>
    </div>
  );
}
