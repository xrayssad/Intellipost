"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Menu, X } from "lucide-react";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { AppIcon } from "@/components/ui/AppIcon";
import { letterApi } from "@/lib/api";
import { useSidebar } from "./use-sidebar";

export default function MainLayout({
  children,
  title,
  subtitle,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}) {
  const router = useRouter();
  const { collapsed, mobileOpen, setMobileOpen, isMobile, toggle } = useSidebar();

  useEffect(() => {
    if (!localStorage.getItem("intellipost.token")) {
      router.replace("/login");
      return;
    }
    let role = "";
    try {
      role = JSON.parse(localStorage.getItem("intellipost.user") || "null")?.role || "";
    } catch {
      role = "";
    }
    if (role && role !== "super_admin") {
      letterApi.deadlineReminders().catch(() => {});
    }
  }, [router]);

  const rail = collapsed ? 64 : 260;

  return (
    <div className="min-h-dvh bg-[#F0EBE9]">
      <div className="hidden sm:block">
        <div className="fixed inset-y-0 left-0 z-40">
          <Sidebar collapsed={collapsed} onToggle={toggle} className="h-dvh" />
        </div>
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 sm:hidden">
          <button className="absolute inset-0 bg-black/35" aria-label="Close menu" onClick={() => setMobileOpen(false)} />
          <div className="relative h-dvh transition-transform duration-200 ease-in-out">
            <Sidebar collapsed={false} onToggle={() => setMobileOpen(false)} className="h-dvh shadow-lg" />
            <button
              type="button"
              className="absolute right-2 top-3 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white"
              onClick={() => setMobileOpen(false)}
              aria-label="Close sidebar"
            >
              <AppIcon icon={X} size={18} />
            </button>
          </div>
        </div>
      ) : null}

      <div
        className="flex min-h-dvh flex-col"
        style={{
          paddingLeft: isMobile ? 0 : rail,
          transition: "padding-left 200ms ease-in-out",
        }}
      >
        <div className="sticky top-0 z-30 flex border-b border-gray-200 bg-white">
          <button
            type="button"
            className="inline-flex h-12 w-12 items-center justify-center sm:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open sidebar"
          >
            <AppIcon icon={Menu} size={20} />
          </button>
          <div className="min-w-0 flex-1">
            <Header title={title} subtitle={subtitle} />
          </div>
        </div>
        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
