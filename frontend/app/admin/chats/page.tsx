"use client";

import { useEffect, useState } from "react";
import { fetchAdminChats, type AdminChat } from "../../lib/admin";
import {
  AdminCell,
  AdminCellStack,
  AdminDataTable,
  AdminEmptyState,
  AdminNotice,
  AdminPageHeader,
  AdminPanel,
  AdminTableRow,
  formatAdminDateTime,
} from "../components/AdminUi";

export default function AdminChatsPage() {
  const [chats, setChats] = useState<AdminChat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    const loadChats = async () => {
      try {
        setLoading(true);
        setError("");
        const nextChats = await fetchAdminChats({
          signal: controller.signal,
        });
        setChats(nextChats);
      } catch (loadError) {
        if (loadError instanceof DOMException && loadError.name === "AbortError") {
          return;
        }

        console.error("Admin chats load failed", loadError);
        setError(loadError instanceof Error ? loadError.message : "Could not load chats.");
      } finally {
        setLoading(false);
      }
    };

    loadChats();

    return () => {
      controller.abort();
    };
  }, []);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Request overview"
        title="Chats"
        description="Monitor conversation activity between shoppers and stores with the latest message context."
      />

      {error ? <AdminNotice tone="error">{error}</AdminNotice> : null}

      <AdminPanel
        title="Conversation overview"
        description={
          loading ? "Loading chats..." : `${chats.length} conversation${chats.length === 1 ? "" : "s"} found.`
        }
      >
        {!loading && chats.length === 0 ? (
          <AdminEmptyState
            title="No chats found"
            description="New shopper-to-store requests will appear here once conversations begin."
          />
        ) : (
          <AdminDataTable
            columns={["User", "Store", "Last message", "Timestamp", "Messages"]}
          >
            {chats.map((chat) => (
              <AdminTableRow key={chat.id}>
                <AdminCell>
                  <AdminCellStack title={chat.user_name} subtitle={chat.user_email} />
                </AdminCell>
                <AdminCell muted>{chat.store_name}</AdminCell>
                <AdminCell muted>{chat.last_message || "No messages yet"}</AdminCell>
                <AdminCell muted>{formatAdminDateTime(chat.timestamp)}</AdminCell>
                <AdminCell>{String(chat.message_count)}</AdminCell>
              </AdminTableRow>
            ))}
          </AdminDataTable>
        )}
      </AdminPanel>
    </div>
  );
}
