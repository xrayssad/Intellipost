"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Building2 } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { IconWell } from "@/components/ui/AppIcon";
import { orgApi } from "@/lib/api";
import { getErrorMessage } from "@/types/api";

type Department = { id: number; name: string; description?: string | null };

export default function DepartmentsPage() {
  const [rows, setRows] = useState<Department[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    orgApi
      .departments()
      .then((res) => setRows(res.data || []))
      .catch((e) => setError(getErrorMessage(e, "Could not load departments.")))
      .finally(() => setLoading(false));
  }, []);

  return (
    <MainLayout title="Departments" subtitle="Every department in this organization uses the same desk">
      {error ? <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      {loading ? <p className="text-sm text-gray-500">Loading…</p> : null}
      {!loading && rows.length === 0 ? (
        <p className="rounded-xl border border-gray-200 bg-white p-8 text-sm text-gray-500">
          This organization has no departments yet. The organization admin adds them under Users.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {rows.map((dept) => (
            <Link
              key={dept.id}
              href={`/departments/${dept.id}`}
              className="rounded-xl border border-gray-200 bg-white p-5 hover:border-[#36A372]"
            >
              <IconWell icon={Building2} />
              <h2 className="font-display mt-4 text-lg">{dept.name}</h2>
              <p className="mt-1 text-sm text-gray-500">{dept.description || "Same letter desk as every other department"}</p>
            </Link>
          ))}
        </div>
      )}
    </MainLayout>
  );
}
