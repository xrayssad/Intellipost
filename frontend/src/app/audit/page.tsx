"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { api, auditApi } from "@/lib/api";
import { AppIcon } from "@/components/ui/AppIcon";

type AuditRow = {
  id: number;
  entity_type: string;
  entity_id: number | null;
  action: string;
  actor_id: number | null;
  actor_name: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

export default function AuditPage() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [exporting, setExporting] = useState(false);

  async function handleExport() {
    setExporting(true);
    try {
      await auditApi.exportCsv();
    } catch {
      setError("Could not export CSV.");
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const { data } = await api.get<AuditRow[]>("/audit/");
        if (!cancelled) setRows(data);
      } catch {
        if (!cancelled) setError("Could not load audit log.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = filter
    ? rows.filter(
        (r) =>
          r.action.toLowerCase().includes(filter.toLowerCase()) ||
          (r.actor_name || "").toLowerCase().includes(filter.toLowerCase())
      )
    : rows;

  return (
    <MainLayout title="Audit log" subtitle="Every state change, who did it and when">
      <div className="space-y-4">
        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by action or actor…"
            className="h-10 w-full max-w-sm rounded-lg border border-gray-300 px-3 text-sm outline-none focus:border-[#36A372]"
          />
          <button
            onClick={handleExport}
            disabled={exporting || rows.length === 0}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#36A372] bg-white px-4 text-sm font-medium text-[#36A372] transition-colors hover:bg-[#E8F6EF] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <AppIcon icon={Download} size={16} />
            {exporting ? "Exporting…" : "Download CSV"}
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-2 text-left">Time</th>
                  <th className="px-4 py-2 text-left">Actor</th>
                  <th className="px-4 py-2 text-left">Action</th>
                  <th className="px-4 py-2 text-left">Entity</th>
                  <th className="px-4 py-2 text-left">Metadata</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="border-t border-gray-100">
                    <td className="px-4 py-2 text-gray-500">
                      {new Date(r.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-2">{r.actor_name || `#${r.actor_id ?? "—"}`}</td>
                    <td className="px-4 py-2 font-medium">{r.action}</td>
                    <td className="px-4 py-2 text-gray-500">
                      {r.entity_type}#{r.entity_id ?? "—"}
                    </td>
                    <td className="px-4 py-2">
                      <code className="text-xs text-gray-600">
                        {r.metadata ? JSON.stringify(r.metadata) : "—"}
                      </code>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                      No entries.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
