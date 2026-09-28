"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import MainLayout from "@/components/layout/MainLayout";
import { letterApi } from "@/lib/api";
import { Letter } from "@/types/letter";
import { deptBySlug } from "@/lib/org";
import { formatDate } from "@/lib/utils";

export default function DepartmentDeskPage() {
  const { slug } = useParams<{ slug: string }>();
  const dept = deptBySlug(slug);
  const [letters, setLetters] = useState<Letter[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    letterApi
      .list()
      .then((res) => setLetters(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const inbox = useMemo(() => {
    if (!dept) return [];
    return letters.filter((l) => {
      const dest = (l.final_department || l.suggested_department || "").toLowerCase().replace(/\s+/g, "_");
      return dest === dept.backend || dest === dept.slug.replace("-", "_") || dest.includes(dept.backend);
    });
  }, [letters, dept]);

  if (!dept) {
    return (
      <MainLayout title="Department">
        <p className="text-sm text-gray-500">Unknown department.</p>
      </MainLayout>
    );
  }

  return (
    <MainLayout title={dept.name} subtitle={`${dept.office} · incoming register`}>
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        {loading ? (
          <p className="p-8 text-center text-sm text-gray-500">Loading…</p>
        ) : inbox.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">No letters routed to this desk yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {inbox.map((letter) => (
              <li key={letter.id}>
                <Link href={`/letters/${letter.id}`} className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="ref-id font-medium text-[#36A372]">{letter.reference_number}</p>
                    <p className="text-sm text-gray-600">{letter.subject || "No subject"}</p>
                  </div>
                  <p className="text-xs text-gray-400">{formatDate(letter.created_at)}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </MainLayout>
  );
}
