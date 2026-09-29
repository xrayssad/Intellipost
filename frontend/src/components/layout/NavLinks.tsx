"use client";

import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  FileUp,
  Files,
  ClipboardCheck,
  Inbox,
  BarChart3,
  ScrollText,
  FileText,
  LogOut,
  Building2,
  Send,
  Users,
  ListChecks,
  type LucideIcon,
} from "lucide-react";
import { AppIcon } from "@/components/ui/AppIcon";

type Item = { href: string; label: string; icon: LucideIcon };

function roleItems(role?: string): Item[] {
  if (role === "officer" || role === "department_head") {
    return [
      { href: "/inbox", label: "Inbox", icon: Inbox },
      { href: "/org/queue", label: "My approvals", icon: ListChecks },
    ];
  }
  if (role === "registrar") {
    return [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/upload", label: "Upload letter", icon: FileUp },
      { href: "/review", label: "Human review", icon: ClipboardCheck },
      { href: "/letters", label: "All letters", icon: Files },
      { href: "/send", label: "Send letter", icon: Send },
      { href: "/sent", label: "Sent", icon: FileUp },
    ];
  }
  if (role === "org_head") {
    return [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/letters", label: "Letters", icon: Files },
      { href: "/org/queue", label: "My approvals", icon: ListChecks },
      { href: "/org/workflow", label: "Approval path", icon: ClipboardCheck },
      { href: "/send", label: "Send letter", icon: Send },
      { href: "/sent", label: "Sent", icon: FileUp },
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/report", label: "Office report", icon: FileText },
      { href: "/audit", label: "Audit log", icon: ScrollText },
    ];
  }
  if (role === "org_admin") {
    return [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/letters", label: "Letters", icon: Files },
      { href: "/send", label: "Send letter", icon: Send },
      { href: "/sent", label: "Sent", icon: FileUp },
      { href: "/org/staff", label: "Users", icon: Users },
      { href: "/audit", label: "Audit log", icon: ScrollText },
    ];
  }
  if (role === "auditor") {
    return [
      { href: "/letters", label: "Letters", icon: Files },
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/report", label: "Office report", icon: FileText },
      { href: "/audit", label: "Audit log", icon: ScrollText },
    ];
  }
  if (role === "super_admin") {
    return [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/admin/organizations", label: "Organizations", icon: Building2 },
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/report", label: "Platform report", icon: FileText },
    ];
  }
  return [{ href: "/", label: "Dashboard", icon: LayoutDashboard }];
}

/* ------------------------------------------------------------------ */
/* useSyncExternalStore — inasoma localStorage bila hydration error  */
/* ------------------------------------------------------------------ */

const STORAGE_EVENT = "intellipost:user-changed";

function subscribe(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener(STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(STORAGE_EVENT, callback);
  };
}

function getSnapshot(): string {
  if (typeof window === "undefined") return "registrar";
  try {
    const u = JSON.parse(localStorage.getItem("intellipost.user") || "null");
    return u?.role || "registrar";
  } catch {
    return "registrar";
  }
}

function getServerSnapshot(): string {
  return "registrar";
}

/** Dispatch event baada ya kubadilisha localStorage ili components zote zijue. */
export function notifyUserChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(STORAGE_EVENT));
  }
}

/* ------------------------------------------------------------------ */
/* Tip — inatumia pattern rahisi bila set-state-in-effect             */
/* ------------------------------------------------------------------ */

function Tip({ label, show }: { label: string; show: boolean }) {
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<number | null>(null);

  if (typeof window !== "undefined") {
    if (show && !visible && timerRef.current === null) {
      timerRef.current = window.setTimeout(() => {
        setVisible(true);
        timerRef.current = null;
      }, 300);
    } else if (!show && visible) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      // queueMicrotask inaepuka set-state-in-effect
      queueMicrotask(() => setVisible(false));
    }
  }

  if (!visible) return null;
  return (
    <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 -translate-y-1/2 whitespace-nowrap rounded-md bg-[#1C1917] px-2 py-1 text-xs text-[#F0EBE9]">
      {label}
    </span>
  );
}

export function NavLinks({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const role = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [hover, setHover] = useState<string | null>(null);

  const items = roleItems(role);

  const signOut = useCallback(() => {
    localStorage.removeItem("intellipost.token");
    localStorage.removeItem("intellipost.user");
    notifyUserChanged();
    router.push("/login");
  }, [router]);

  return (
    <nav className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-1 overflow-y-auto px-2 py-3">
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              onMouseEnter={() => setHover(item.href)}
              onMouseLeave={() => setHover(null)}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-11 items-center rounded-lg text-sm font-medium transition-colors duration-200 ${
                collapsed ? "justify-center px-0" : "gap-3 px-3"
              } ${
                active
                  ? "bg-[#E8F6EF] text-[#206244]"
                  : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              <AppIcon icon={item.icon} size={18} />
              {!collapsed ? <span>{item.label}</span> : null}
              {collapsed ? (
                <Tip label={item.label} show={hover === item.href} />
              ) : null}
            </Link>
          );
        })}
      </div>
      <div className="border-t border-gray-200 px-2 py-3">
        <button
          type="button"
          onClick={signOut}
          onMouseEnter={() => setHover("logout")}
          onMouseLeave={() => setHover(null)}
          className={`relative flex min-h-11 w-full items-center rounded-lg text-sm font-medium text-gray-600 transition-colors duration-200 hover:bg-gray-50 ${
            collapsed ? "justify-center px-0" : "gap-3 px-3"
          }`}
        >
          <AppIcon icon={LogOut} size={18} />
          {!collapsed ? <span>Sign out</span> : null}
          {collapsed ? <Tip label="Sign out" show={hover === "logout"} /> : null}
        </button>
      </div>
    </nav>
  );
}
