"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Files, Clock3, CircleCheck, TriangleAlert, ArrowRight, FileText } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { AppIcon, IconWell } from "@/components/ui/AppIcon";
import { PlatformStats, usePlatformReport } from "@/components/platform/PlatformPanels";
import { letterApi } from "@/lib/api";
import { LetterSubject } from "@/components/letters/ConfidentialMark";
import { Letter } from "@/types/letter";
import { formatDate } from "@/lib/utils";

export default function DashboardPage() {
  const [role, setRole] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      setRole(JSON.parse(localStorage.getItem("intellipost.user") || "null")?.role || null);
    } catch {
      setRole(null);
    }
    setReady(true);
  }, []);

  if (!ready) {
    return (
      <MainLayout title="Dashboard">
        <p className="text-sm text-gray-500">Loading…</p>
      </MainLayout>
    );
  }
  if (role === "super_admin") return <PlatformDashboard />;
  return <OfficeDashboard showReport={role === "org_head" || role === "auditor"} />;
}

function PlatformDashboard() {
  const { report, error, loading } = usePlatformReport();
  return (
    <MainLayout title="Platform" subtitle="Who has joined. Not what they write.">
      <Link
        href="/report"
        className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-5 py-4"
      >
        <span>
          <span className="block text-sm font-medium text-gray-900">Platform report</span>
          <span className="block text-sm text-gray-500">
            Registered, approved, pending, and removed. No letter contents.
          </span>
        </span>
        <span className="inline-flex h-10 items-center rounded-lg bg-[#36A372] px-4 text-sm font-medium text-white">
          Open report
        </span>
      </Link>
      {error ? <p className="mb-4 text-sm text-red-700">{error}</p> : null}
      {loading || !report ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : (
        <>
          <PlatformStats report={report} />
          <section className="rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-sm leading-6 text-gray-800">{report.headline}</p>
            <Link href="/admin/organizations" className="mt-4 inline-flex text-sm font-medium text-[#206244]">
              Review organization requests
            </Link>
          </section>
        </>
      )}
    </MainLayout>
  );
}

function OfficeDashboard({ showReport }: { showReport: boolean }) {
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
    pending: letters.filter((l) => l.status === "pending_review").length,
    routed: letters.filter((l) => l.status === "routed" || l.status === "in_review").length,
    urgent: letters.filter((l) => l.urgency === "high" || l.urgency === "critical").length,
  };

  const recentLetters = letters.slice(0, 6);

  return (
    <MainLayout title="Dashboard" subtitle="This organization’s letters">
      {showReport ? <ReportBanner /> : null}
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
                    <td className="max-w-xs px-6 py-3"><LetterSubject letter={letter} /></td>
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

function ReportBanner() {
  return (
    <Link
      href="/report"
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-5 py-4"
    >
      <span className="flex items-center gap-3">
        <FileText size={20} className="text-[#36A372]" strokeWidth={1.65} />
        <span>
          <span className="block text-sm font-medium text-gray-900">Office report</span>
          <span className="block text-sm text-gray-500">Download the PDF of what this office should do next.</span>
        </span>
      </span>
      <span className="inline-flex h-10 items-center rounded-lg bg-[#36A372] px-4 text-sm font-medium text-white">
        Open report
      </span>
    </Link>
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
