"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Building2, CircleCheck, Clock3, Trash2, XCircle } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { StatGrid } from "@/components/ui/StatGrid";
import { adminApi } from "@/lib/api";
import { getErrorMessage } from "@/types/api";

export type PlatformReport = {
  counts: {
    registered: number;
    approved: number;
    pending: number;
    rejected: number;
    deleted: number;
  };
  approval_rate: number | null;
  median_decision_hours: number | null;
  growth: { last_30_days: number; previous_30_days: number; change_percent: number };
  by_location: { location: string; approved: number; pending: number }[];
  oldest_pending: { id: number; name: string; location?: string | null; waiting_days: number } | null;
  monthly: { month: string; registered: number; approved: number }[];
  headline: string;
  brief: { key: string; title: string; sentence: string }[];
};

export function usePlatformReport() {
  const [report, setReport] = useState<PlatformReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminApi
      .platformReport()
      .then((res) => setReport(res.data))
      .catch((e) => setError(getErrorMessage(e, "Could not load the platform report.")))
      .finally(() => setLoading(false));
  }, []);

  return { report, error, loading };
}

export function PlatformStats({ report }: { report: PlatformReport }) {
  const counts = report.counts;
  return (
    <StatGrid
      items={[
        { label: "Registered", value: counts.registered, icon: Building2 },
        { label: "Approved", value: counts.approved, icon: CircleCheck },
        { label: "Pending", value: counts.pending, icon: Clock3 },
        { label: "Removed", value: counts.deleted, icon: Trash2 },
      ]}
    />
  );
}

export function PlatformAnalytics() {
  const { report, error, loading } = usePlatformReport();
  return (
    <MainLayout title="Analytics" subtitle="How the network of organizations is growing">
      {error ? <p className="mb-4 text-sm text-red-700">{error}</p> : null}
      {loading || !report ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : (
        <div className="space-y-6">
          <p className="rounded-xl border border-gray-200 bg-white px-5 py-4 text-sm leading-6 text-gray-800">
            {report.headline}
          </p>
          <PlatformStats report={report} />
          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard title="Registrations and approvals" subtitle="Last six months. Approvals are decisions, not letters.">
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={report.monthly}>
                  <CartesianGrid stroke="#E5E7EB" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="registered" name="Registered" stroke="#1C1917" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="approved" name="Approved" stroke="#36A372" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Where offices sit" subtitle="Live and waiting organizations by location.">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={report.by_location}>
                  <CartesianGrid stroke="#E5E7EB" vertical={false} />
                  <XAxis dataKey="location" tick={{ fontSize: 12 }} interval={0} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="approved" name="Approved" fill="#36A372" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="pending" name="Pending" fill="#1C1917" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
          <p className="text-sm text-gray-500">
            {report.counts.rejected} rejected. Acceptance of decided requests:{" "}
            {report.approval_rate == null ? "not enough decisions yet" : `${report.approval_rate}%`}.
            {report.median_decision_hours != null
              ? ` A typical decision takes about ${report.median_decision_hours} hours.`
              : ""}
          </p>
        </div>
      )}
    </MainLayout>
  );
}

export function PlatformReport() {
  const { report, error, loading } = usePlatformReport();
  return (
    <MainLayout title="Platform report" subtitle="Registrations only. Letter contents stay inside each organization.">
      {error ? <p className="mb-4 text-sm text-red-700">{error}</p> : null}
      {loading || !report ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : (
        <div className="space-y-6">
          <PlatformStats report={report} />
          <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
            <p className="text-sm leading-6 text-gray-800">{report.headline}</p>
            <p className="mt-3 text-sm text-gray-500">
              Registered {report.counts.registered} · Approved {report.counts.approved} · Pending {report.counts.pending} · Rejected {report.counts.rejected} · Removed {report.counts.deleted}
            </p>
          </section>
          <ul className="space-y-3">
            {report.brief.map((item) => (
              <li key={item.key} className="rounded-xl border border-gray-200 bg-white p-5">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{item.title}</p>
                <p className="mt-2 text-sm leading-6 text-gray-800">{item.sentence}</p>
              </li>
            ))}
          </ul>
          <p className="flex items-center gap-2 text-sm text-gray-500">
            <XCircle size={16} className="text-[#36A372]" />
            This report does not name senders, subjects, or letters.
          </p>
        </div>
      )}
    </MainLayout>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5">
      <h3 className="font-medium text-gray-900">{title}</h3>
      <p className="mt-1 mb-4 text-sm text-gray-500">{subtitle}</p>
      {children}
    </section>
  );
}
