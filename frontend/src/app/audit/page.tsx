"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import Link from "next/link";
import { api, auditApi, orgApi } from "@/lib/api";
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
  const [deptNames, setDeptNames] = useState<Record<number, string>>({});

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
        const [log, depts] = await Promise.all([
          api.get<AuditRow[]>("/audit/"),
          orgApi.departments().catch(() => ({ data: [] as { id: number; name: string }[] })),
        ]);
        if (cancelled) return;
        setRows(log.data);
        const names: Record<number, string> = {};
        for (const dept of depts.data) names[dept.id] = dept.name;
        setDeptNames(names);
      } catch (e: unknown) {
        if (!cancelled) {
          const status =
            e && typeof e === "object" && "response" in e
              ? (e as { response?: { status?: number } }).response?.status
              : undefined;
          setError(
            status === 403
              ? "The audit log is for the auditor, the head, and the organization admin."
              : "Could not load audit log."
          );
        }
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
                  <th className="px-4 py-3 text-left">Time</th>
                  <th className="px-4 py-3 text-left">Actor</th>
                  <th className="px-4 py-3 text-left">What happened</th>
                  <th className="px-4 py-3 text-left">Letter</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="border-t border-gray-100 align-top">
                    <td className="whitespace-nowrap px-4 py-3 text-gray-500">
                      {new Date(r.created_at).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {r.actor_name || "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-800">
                      {describeEvent(r, deptNames)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {r.entity_type === "letter" && r.entity_id ? (
                        <Link
                          href={`/letters/${r.entity_id}`}
                          className="text-[#36A372] hover:underline"
                        >
                          Letter {r.entity_id}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-gray-500">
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

function deptLabel(id: unknown, names: Record<number, string>) {
  const number = Number(id);
  if (!Number.isFinite(number)) return "";
  return names[number] || `department #${number}`;
}

function describeEvent(row: AuditRow, names: Record<number, string>) {
  const meta = row.metadata || {};
  const text = (key: string) => {
    const value = meta[key];
    if (value == null || value === "" || value === "null") return "";
    return String(value);
  };
  if (row.action === "upload_ocr") return `Uploaded ${text("filename") || "a letter"}`;
  if (row.action === "classify") {
    const suggested = text("suggested_department") || "no department";
    const confidence = Number(meta.confidence);
    return Number.isFinite(confidence)
      ? `Suggested ${suggested} (${Math.round(confidence * 100)}%)`
      : `Suggested ${suggested}`;
  }
  if (row.action === "route") {
    const target = deptLabel(meta.department_id, names) || "a department";
    return text("action") === "overridden"
      ? `Routed to ${target}, overriding the suggestion`
      : `Confirmed routing to ${target}`;
  }
  if (row.action === "re_route") {
    const target = deptLabel(meta.to_department_id, names) || "another department";
    const reason = text("reason");
    return reason ? `Re-routed to ${target}: ${reason}` : `Re-routed to ${target}`;
  }
  if (row.action === "status_change") {
    return `Status set to ${(text("status") || "a new status").replaceAll("_", " ")}`;
  }
  if (row.action === "response_added") {
    const reply = text("text");
    const file = text("file");
    return ["Added a response", reply, file ? `file ${file}` : ""].filter(Boolean).join(" · ");
  }
  if (row.action === "approve") {
    return text("comment") ? `Approved: ${text("comment")}` : "Approved";
  }
  if (row.action === "reject") return `Rejected: ${text("reason") || "no reason given"}`;
  return row.action.replaceAll("_", " ");
}
