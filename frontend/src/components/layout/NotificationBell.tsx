"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { AppIcon } from "@/components/ui/AppIcon";
import { api } from "@/lib/api";

type Notification = {
  id: number;
  letter_id: number | null;
  title: string;
  body: string | null;
  link: string | null;
  is_read: boolean;
  sent_at: string;
};

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [count, setCount] = useState(0);

  async function refresh() {
    try {
      const [list, unread] = await Promise.all([
        api.get<Notification[]>("/notifications/?limit=10"),
        api.get<{ count: number }>("/notifications/unread-count"),
      ]);
      setItems(list.data);
      setCount(unread.data.count);
    } catch {
      // ignore for now
    }
  }

  useEffect(() => {
    refresh();
    const id = window.setInterval(refresh, 60000);
    return () => window.clearInterval(id);
  }, []);

  async function markRead(id: number) {
    await api.patch(`/notifications/${id}/read`);
    refresh();
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-gray-50"
        aria-label="Notifications"
      >
        <AppIcon icon={Bell} size={20} />
        {count > 0 ? (
          <span className="absolute right-1.5 top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#36A372] px-1 text-[10px] font-semibold text-white">
            {count > 9 ? "9+" : count}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 mt-1 w-80 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-2">
            <p className="text-sm font-medium">Notifications</p>
            <button
              onClick={refresh}
              className="text-xs text-gray-500 hover:text-[#36A372]"
            >
              Refresh
            </button>
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {items.length === 0 ? (
              <li className="px-4 py-6 text-center text-sm text-gray-500">
                No notifications yet.
              </li>
            ) : (
              items.map((n) => (
                <li
                  key={n.id}
                  className={`border-b border-gray-50 px-4 py-3 text-sm ${
                    n.is_read ? "bg-white" : "bg-[#F7FBF9]"
                  }`}
                >
                  <Link
                    href={n.link || "#"}
                    onClick={() => markRead(n.id)}
                    className="block"
                  >
                    <p className="font-medium">{n.title}</p>
                    {n.body ? (
                      <p className="mt-0.5 text-xs text-gray-500">{n.body}</p>
                    ) : null}
                    <p className="mt-1 text-[10px] text-gray-400">
                      {new Date(n.sent_at).toLocaleString()}
                    </p>
                  </Link>
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
