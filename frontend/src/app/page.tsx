"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Files, Clock3, CircleCheck, TriangleAlert, ArrowRight } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { AppIcon, IconWell } from "@/components/ui/AppIcon";
import { letterApi } from "@/lib/api";
import { Letter } from "@/types/letter";
import { formatDate } from "@/lib/utils";

export default function DashboardPage() {
  const [letters, setLetters] = useState<Letter[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    letterApi
      .list()
      .then((res) => setLetters(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const stats = {
    total: letters.length,
    pending: letters.filter((l) => l.status === "pending" || l.status === "human_review").length,
    routed: letters.filter((l) => l.status === "routed" || l.status === "completed").length,
    urgent: letters.filter((l) => l.urgency === "urgent" || l.urgency === "high").length,
  };

  const recentLetters = letters.slice(0, 6);

  return (
    <MainLayout title="Dashboard" subtitle="Overview of letter routing activity">
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Letters" value={stats.total} icon={Files} />
        <StatCard title="Pending Review" value={stats.pending} icon={Clock3} />
        <StatCard title="Successfully Routed" value={stats.routed} icon={CircleCheck} />
        <StatCard title="Urgent / High" value={stats.urgent} icon={TriangleAlert} />
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
          <h3 className="font-semibold text-gray-900">Recent Letters</h3>
          <Link href="/letters" className="flex items-center gap-1 text-sm text-[#36A372] hover:underline">
            View all <AppIcon icon={ArrowRight} size={16} />
          </Link>
        </div>

        {loading ? (
          <div className="p-8 text-center text-gray-500">Loading...</div>
        ) : recentLetters.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            No letters yet. Upload your first letter to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-6 py-3 text-left font-medium">Reference</th>
                  <th className="px-6 py-3 text-left font-medium">Subject</th>
                  <th className="px-6 py-3 text-left font-medium">Department</th>
                  <th className="px-6 py-3 text-left font-medium">Urgency</th>
                  <th className="px-6 py-3 text-left font-medium">Status</th>
                  <th className="px-6 py-3 text-left font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {recentLetters.map((letter) => (
                  <tr key={letter.id} className="hover:bg-gray-50">
                    <td className="px-6 py-3">
                      <Link href={`/letters/${letter.id}`} className="ref-id font-medium text-[#36A372] hover:underline">
                        {letter.reference_number}
                      </Link>
                    </td>
                    <td className="max-w-xs truncate px-6 py-3">{letter.subject || "—"}</td>
                    <td className="px-6 py-3 capitalize">
                      {letter.suggested_department?.replace("_", " ") || "—"}
                    </td>
                    <td className="px-6 py-3 capitalize">{letter.urgency}</td>
                    <td className="px-6 py-3 capitalize">{letter.status.replace("_", " ")}</td>
                    <td className="px-6 py-3 text-gray-500">{formatDate(letter.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </MainLayout>
  );
}

function StatCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: typeof Files;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">{title}</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
        </div>
        <IconWell icon={icon} />
      </div>
    </div>
  );
}
