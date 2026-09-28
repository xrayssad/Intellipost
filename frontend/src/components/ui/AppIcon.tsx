"use client";

import type { LucideIcon } from "lucide-react";

type AppIconProps = {
  icon: LucideIcon;
  size?: number;
  className?: string;
};

/** All product icons: Fresh Pine, same stroke at every size. */
export function AppIcon({ icon: Icon, size = 20, className = "" }: AppIconProps) {
  return (
    <Icon
      size={size}
      strokeWidth={1.65}
      absoluteStrokeWidth
      className={`text-[#36A372] shrink-0 ${className}`}
      aria-hidden="true"
    />
  );
}

export function IconWell({
  icon,
  size = 20,
}: {
  icon: LucideIcon;
  size?: number;
}) {
  return (
    <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#E8F6EF]">
      <AppIcon icon={icon} size={size} />
    </span>
  );
}

export function LogoMark() {
  return (
    <svg viewBox="0 0 32 32" className="h-9 w-9 shrink-0" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#36A372" />
      <path
        d="M10 9.2h8.4c.55 0 .82.06 1.04.17.22.1.4.28.5.5.11.22.16.49.16 1.04V22.8H12.2c-.55 0-.82-.06-1.04-.17-.22-.1-.4-.28-.5-.5-.11-.22-.16-.49-.16-1.04V9.2Z"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M13 13.2h6.2M13 16.4h6.2M13 19.6h3.8"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
