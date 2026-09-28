"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Line,
  LineChart,
} from "recharts";
import MainLayout from "@/components/layout/MainLayout";
import { api } from "@/lib/api";

type Summary = {
  total: number;
  by_status: Record<string, number>;
  by_department: { department: string; count: number }[];
  backlog: number;
  avg_route_hours?: number;
  avg_close_hours?: number;
};

type TimeseriesPoint = { date: string; count: number };

export default function AnalyticsPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [series, setSeries] = useState<TimeseriesPoint[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const token = localStorage.getItem("intellipost.token");
        if (!token) {
          setError("Not signed in. Go to /login.");
          return;
        }

        // Paths match running API: /api/v1/summary and /api/v1/timeseries
        const [sumRes, tsRes] = await Promise.all([
          api.get<Summary>("/summary"),
          api.get<TimeseriesPoint[]>("/timeseries", { params: { days: 14 } }),
        ]);

        if (cancelled) return;
        setSummary(sumRes.data);
        setSeries(Array.isArray(tsRes.data) ? tsRes.data : []);
      } catch (e: any) {
        if (cancelled) return;
        const status = e?.response?.status;
        const detail = e?.response?.data?.detail;
        const msg =
          status === 401
            ? "Session expired. Sign in again."
            : status === 403
              ? "No permission for analytics."
              : status === 404
                ? "Analytics endpoint not found (check /summary path)."
                : typeof detail === "string"
                  ? detail
                  : e?.message || "Could not load analytics.";
        setError(msg);
        console.error("analytics load failed", status, detail || e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const statusData = summary
    ? Object.entries(summary.by_status || {}).map(([name, value]) => ({
        name: name.replace(/_/g, " "),
        value,
      }))
    : [];

  const deptData = (summary?.by_department || []).map((d) => ({
    name: d.department,
    count: d.count,
  }));

  return (
    <MainLayout title="Analytics" subtitle="Volume, backlog, and routing performance">
      {loading ? (
        <p className="text-sm text-gray-500">Loading analytics…</p>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-white p-5 text-sm text-red-800">
          {error}
          <p className="mt-2 text-xs text-gray-500">
            Expected API: GET /api/v1/summary and GET /api/v1/timeseries
          </p>
        </div>
      ) : summary ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Total letters" value={summary.total} />
            <Kpi label="Backlog" value={summary.backlog} accent />
            <Kpi label="Avg time to route" value={`${summary.avg_route_hours ?? "—"}h`} />
            <Kpi label="Avg time to close" value={`${summary.avg_close_hours ?? "—"}h`} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-gray-200 bg-white p-5">
              <h3 className="font-display mb-4 text-base">By status</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#36A372" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-xl border border-gray-200 bg-white p-5">
              <h3 className="font-display mb-4 text-base">By department</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#36A372" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <section className="rounded-xl border border-gray-200 bg-white p-5">
            <h3 className="font-display mb-4 text-base">Letters over time</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="count" stroke="#36A372" strokeWidth={2} dot />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      ) : null}
    </MainLayout>
  );
}

function Kpi({
  label,
  value,
  accent,
}: {
  label: string;
  value: string | number;
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${accent ? "text-[#36A372]" : "text-gray-900"}`}>
        {value}
      </p>
    </div>
  );
}
