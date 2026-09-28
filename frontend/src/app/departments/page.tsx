"use client";

import Link from "next/link";
import { Building2 } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { IconWell } from "@/components/ui/AppIcon";
import { DEPARTMENTS } from "@/lib/org";

export default function DepartmentsPage() {
  return (
    <MainLayout title="Departments" subtitle="Organizational directory used by the routing model">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {DEPARTMENTS.map((d) => (
          <Link
            key={d.slug}
            href={`/departments/${d.slug}`}
            className="rounded-xl border border-gray-200 bg-white p-5 hover:border-[#36A372]"
          >
            <IconWell icon={Building2} />
            <h2 className="font-display mt-4 text-lg">{d.name}</h2>
            <p className="mt-1 text-sm text-gray-500">{d.office}</p>
            <p className="ref-id mt-3 text-xs text-gray-400">{d.backend}</p>
          </Link>
        ))}
      </div>
    </MainLayout>
  );
}
