"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import MainLayout from "@/components/layout/MainLayout";
import { notifApi } from "@/lib/api";

type Notif = {
  id: number;
  title?: string;
  message?: string;
  body?: string;
  read?: boolean;
  is_read?: boolean;
  created_at?: string;
  letter_id?: number;
};

function isRead(n: Notif) {
  return Boolean(n.read ?? n.is_read);
}

function textOf(n: Notif) {
  return n.message || n.body || n.title || "Notification";
}

export default function NotificationsPage() {
  const [items, setItems] = useState<Notif[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await notifApi.list();
      const list = Array.isArray(data)
        ? data
        : data?.items || data?.notifications || [];
      setItems(list);
    } catch (e: any) {
      setError(
        e?.response?.data?.detail ||
          `Could not load notifications (${e?.response?.status || "network"}).`
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function markOne(id: number) {
    setBusyId(id);
    setError("");
    try {
      await notifApi.markRead(id);
      setItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true, is_read: true } : n))
      );
      await load();
    } catch (e: any) {
      setError(
        `Mark read failed (${e?.response?.status}): ${
          e?.response?.data?.detail || e.message
        }`
      );
    } finally {
      setBusyId(null);
    }
  }

  async function markAll() {
    setError("");
    try {
      await notifApi.readAll();
      await load();
    } catch (e: any) {
      setError(
        `Mark all failed (${e?.response?.status}): ${
          e?.response?.data?.detail || e.message
        }`
      );
    }
  }

  return (
    <MainLayout
      title="Notifications"
      subtitle="Department staff mark letters read — office head can track delivery"
    >
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-gray-500">{items.length} notification(s)</p>
        <button
          type="button"
          onClick={markAll}
          className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium hover:bg-gray-50"
        >
          Mark all read
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : error ? (
        <p className="rounded-xl border bg-white p-4 text-sm text-red-700">{error}</p>
      ) : items.length === 0 ? (
        <p className="rounded-xl border bg-white p-8 text-center text-sm text-gray-500">
          No notifications yet. Route a letter to this department to generate alerts.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
          {items.map((n) => (
            <li
              key={n.id}
              className={`flex items-start justify-between gap-3 px-5 py-4 ${
                isRead(n) ? "bg-white" : "bg-[#E8F6EF]/40"
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900">{textOf(n)}</p>
                {n.created_at ? (
                  <p className="mt-1 text-xs text-gray-400">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                ) : null}
                {n.letter_id ? (
                  <Link
                    href={`/letters/${n.letter_id}`}
                    className="mt-1 inline-block text-xs font-medium text-[#36A372] hover:underline"
                  >
                    Open letter #{n.letter_id}
                  </Link>
                ) : null}
              </div>
              {!isRead(n) ? (
                <button
                  type="button"
                  disabled={busyId === n.id}
                  onClick={() => markOne(n.id)}
                  className="shrink-0 rounded-lg border border-gray-200 px-2 py-1 text-xs font-medium hover:bg-gray-50 disabled:opacity-50"
                >
                  {busyId === n.id ? "…" : "Mark read"}
                </button>
              ) : (
                <span className="shrink-0 text-xs text-gray-400">Read</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </MainLayout>
  );
}
