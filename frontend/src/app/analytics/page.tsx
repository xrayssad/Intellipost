"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
import { Download } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { PlatformAnalytics } from "@/components/platform/PlatformPanels";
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

type DeptInsight = {
  department: string;
  letters: number;
  open: number;
  dominant_kind: string | null;
  kind_counts?: Record<string, number>;
  top_issue: string | null;
  top_issue_count: number;
  assessment: string;
  recommendation: string;
};

type BriefItem = { key: string; title: string; sentence: string };

type Insights = {
  headline: string;
  departments: DeptInsight[];
  brief?: BriefItem[];
};

const STATUS_NOTES: Record<string, string> = {
  uploaded: "Received. The text has not been read yet.",
  ocr_processing: "The letter text is being read.",
  pending_review: "Waiting for the registrar to confirm the department.",
  routed: "Sent to an office. The officer has not finished it.",
  in_review: "An officer is reviewing it now.",
  actioned: "A decision has been recorded.",
  closed: "The letter is closed.",
};

const KIND_ACTION: Record<string, string> = {
  complaint: "Reply to the repeated complaint and record what was done.",
  "payment request": "Check the open invoices and approve payment before the deadline.",
  "leave request": "Confirm the leave and name who will cover the work.",
  "staff request": "Complete the open staff approvals.",
  tender: "Watch the tender dates so bids are not late.",
  "court matter": "Prepare the legal reply before the hearing date.",
  "ICT request": "Fix the system faults that affect office services.",
  other: "Review letters with no clear category and route those still open.",
};

type BarPoint = {
  name: string;
  count: number;
  percent: number;
  note: string;
};

function share(count: number, total: number) {
  if (!total) return 0;
  return Math.round((count / total) * 100);
}

function deptNote(dept: DeptInsight) {
  if (!dept.letters) return "This department has no letters.";
  const kind = dept.dominant_kind || "other";
  const kindCount = dept.kind_counts?.[kind] ?? dept.letters;
  const repeated =
    dept.top_issue && dept.top_issue_count > 1
      ? `Most repeated: ${dept.top_issue} (${dept.top_issue_count} times). It is a ${kind}.`
      : `Most repeated: ${kind} (${kindCount} of ${dept.letters}).${
          dept.top_issue ? ` Leading subject: ${dept.top_issue}.` : ""
        }`;
  const action = KIND_ACTION[kind] || KIND_ACTION.other;
  return `${repeated} Action: ${action}`;
}

export default function AnalyticsPage() {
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
      <MainLayout title="Analytics">
        <p className="text-sm text-gray-500">Loading…</p>
      </MainLayout>
    );
  }
  if (role === "super_admin") return <PlatformAnalytics />;
  if (role === "org_head" || role === "auditor") return <OfficeAnalytics />;
  return <AnalyticsDenied />;
}

function AnalyticsDenied() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/");
  }, [router]);
  return (
    <MainLayout title="Analytics">
      <p className="text-sm text-gray-500">This account does not receive office analytics.</p>
    </MainLayout>
  );
}

function OfficeAnalytics() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [series, setSeries] = useState<TimeseriesPoint[]>([]);
  const [insights, setInsights] = useState<Insights | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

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
        const [sumRes, tsRes, insightRes] = await Promise.all([
          api.get<Summary>("/summary"),
          api.get<TimeseriesPoint[]>("/timeseries", { params: { days: 14 } }),
          api.get<Insights>("/insights"),
        ]);

        if (cancelled) return;
        setSummary(sumRes.data);
        setSeries(Array.isArray(tsRes.data) ? tsRes.data : []);
        setInsights(insightRes.data);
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

  const total = summary?.total || 0;
  const statusData = summary
    ? Object.entries(summary.by_status || {}).map(([name, value]) => ({
        name: name.replace(/_/g, " "),
        key: name,
        count: value,
        percent: share(value, total),
        note: STATUS_NOTES[name] || "Letters in this stage.",
      }))
    : [];

  async function downloadReport() {
    setExporting(true);
    setExportError("");
    try {
      const res = await api.get("/report", { responseType: "blob" });
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const url = URL.createObjectURL(res.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `intellipost-office-report-${stamp}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setExportError("Could not download the office report.");
    } finally {
      setExporting(false);
    }
  }

  const deptData = (insights?.departments || []).map((dept) => ({
    name: dept.department,
    count: dept.letters,
    percent: share(dept.letters, total),
    note: deptNote(dept),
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
          <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Office brief</p>
                <h2 className="font-display mt-1 text-xl text-gray-900">What to do before the next deadline</h2>
              </div>
              <button
                type="button"
                onClick={downloadReport}
                disabled={exporting}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#36A372] px-4 text-sm font-medium text-white transition-colors hover:bg-[#2F8E63] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download size={16} className="text-white" strokeWidth={1.65} />
                {exporting ? "Preparing…" : "Download PDF"}
              </button>
            </div>
            {exportError ? <p className="mt-3 text-sm text-red-700">{exportError}</p> : null}
            <ol className="mt-5 space-y-4">
              {(insights?.brief || []).map((item) => (
                <li key={item.key} className="border-l-2 border-[#36A372] pl-4">
                  <p className="text-xs font-medium text-[#206244]">{item.title}</p>
                  <p className="mt-1 text-sm leading-6 text-gray-900">{item.sentence}</p>
                </li>
              ))}
            </ol>
          </section>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Total letters" value={summary.total} />
            <Kpi label="Backlog" value={summary.backlog} accent />
            <Kpi label="Avg time to route" value={`${summary.avg_route_hours ?? "—"}h`} />
            <Kpi label="Avg time to close" value={`${summary.avg_close_hours ?? "—"}h`} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-gray-200 bg-white p-5">
              <h3 className="font-display text-base">By status</h3>
              <p className="mb-4 mt-1 text-xs text-gray-500">Hover a bar for a short note.</p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip content={<BarTip />} cursor={{ fill: "#E8F6EF" }} />
                    <Bar dataKey="count" fill="#36A372" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ShareList rows={statusData} />
            </section>

            <section className="rounded-xl border border-gray-200 bg-white p-5">
              <h3 className="font-display text-base">By department</h3>
              <p className="mb-4 mt-1 text-xs text-gray-500">Hover a bar for a short note.</p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip content={<BarTip />} cursor={{ fill: "#E8F6EF" }} />
                    <Bar dataKey="count" fill="#36A372" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ShareList rows={deptData} />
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

function BarTip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload: BarPoint }[];
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="max-w-xs rounded-lg border border-gray-200 bg-white px-3 py-2 shadow-sm">
      <p className="text-sm font-medium text-gray-900">{row.name}</p>
      <p className="text-sm text-gray-700">
        {row.count} letters · {row.percent}%
      </p>
      <p className="mt-1 text-sm text-gray-600">{row.note}</p>
    </div>
  );
}

function ShareList({ rows }: { rows: BarPoint[] }) {
  if (!rows.length) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {rows.map((row) => (
        <li
          key={row.name}
          className="rounded-md bg-[#F0EBE9] px-2 py-1 text-xs text-gray-700"
        >
          {row.name} · {row.count} · {row.percent}%
        </li>
      ))}
    </ul>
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
