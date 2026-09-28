"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Search, CircleUser } from "lucide-react";
import { AppIcon } from "@/components/ui/AppIcon";
import LangToggle from "@/components/LangToggle";
import { notifApi } from "@/lib/api";

export default function Header({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  const router = useRouter();
  const [user, setUser] = useState<{ full_name?: string; role?: string } | null>(
    null,
  );
  const [unread, setUnread] = useState(0);
  const [query, setQuery] = useState("");

  useEffect(() => {
    try {
      setUser(JSON.parse(localStorage.getItem("intellipost.user") || "null"));
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function tick() {
      try {
        const { data } = await notifApi.unreadCount();
        const n =
          typeof data === "number" ? data : data?.count ?? data?.unread ?? 0;
        if (!cancelled) setUnread(Number(n) || 0);
      } catch {
        if (!cancelled) setUnread(0);
      }
    }
    tick();
    const id = window.setInterval(tick, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    router.push(`/letters?q=${encodeURIComponent(q)}`);
  }

  return (
    <header className="bg-white">
      <div className="flex items-center justify-between gap-3 px-3 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <h2 className="font-display truncate text-lg sm:text-xl">{title}</h2>
          {subtitle ? (
            <p className="mt-0.5 truncate text-sm text-gray-500">{subtitle}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <LangToggle />

          <form
            onSubmit={submitSearch}
            className="hidden items-center gap-2 rounded-lg bg-gray-100 px-3 py-2 md:flex md:w-64"
          >
            <AppIcon icon={Search} size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full bg-transparent text-sm outline-none"
              placeholder="Search registry…"
            />
          </form>

          <Link
            href="/notifications"
            className="relative inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-gray-50"
            aria-label="Notifications"
          >
            <AppIcon icon={Bell} size={20} />
            {unread > 0 ? (
              <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#36A372] px-1 text-[10px] font-bold text-white">
                {unread > 9 ? "9+" : unread}
              </span>
            ) : null}
          </Link>

          <div className="hidden items-center gap-2 border-l border-gray-200 pl-3 sm:flex">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#E8F6EF]">
              <AppIcon icon={CircleUser} size={18} />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-medium">{user?.full_name || "User"}</p>
              <p className="text-xs capitalize text-gray-500">
                {user?.role?.replace("_", " ") || ""}
              </p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
