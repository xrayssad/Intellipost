"use client";

import Link from "next/link";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { AppIcon, LogoMark } from "@/components/ui/AppIcon";
import { NavLinks } from "./NavLinks";

export default function Sidebar({
  collapsed,
  onToggle,
  className = "",
}: {
  collapsed: boolean;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <aside
      className={`flex h-full flex-col border-r border-gray-200 bg-white ${className}`}
      style={{
        width: collapsed ? 64 : 260,
        transition: "width 200ms ease-in-out",
      }}
    >
      <div
        className={`flex shrink-0 items-center border-b border-gray-200 ${
          collapsed ? "h-14 justify-center px-1" : "h-14 justify-between px-3"
        }`}
      >
        <Link href="/" className="flex min-w-0 items-center gap-2">
          <LogoMark />
          {!collapsed ? (
            <span className="font-display truncate text-base leading-none">IntelliPost</span>
          ) : null}
        </Link>
        {!collapsed ? (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={!collapsed}
            aria-label="Collapse sidebar"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 transition-transform duration-150 ease-in-out hover:bg-gray-50 active:scale-95"
          >
            <AppIcon icon={PanelLeftClose} size={18} />
          </button>
        ) : null}
      </div>

      {collapsed ? (
        <div className="flex justify-center border-b border-gray-200 py-2">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={!collapsed}
            aria-label="Expand sidebar"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 transition-transform duration-150 ease-in-out hover:bg-gray-50 active:scale-95"
          >
            <AppIcon icon={PanelLeftOpen} size={18} />
          </button>
        </div>
      ) : null}

      <NavLinks collapsed={collapsed} />
    </aside>
  );
}
