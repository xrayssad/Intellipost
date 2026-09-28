"use client";

import { useEffect, useState } from "react";
import { api, letterApi } from "@/lib/api";

type Dept = { id: number; name: string };

export default function ReroutePanel({
  letterId,
  currentDepartmentId,
  onDone,
}: {
  letterId: number;
  currentDepartmentId?: number | null;
  onDone: () => void;
}) {
  const [depts, setDepts] = useState<Dept[]>([]);
  const [departmentId, setDepartmentId] = useState<string>("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    api
      .get("/departments")
      .then((r) => setDepts(r.data || []))
      .catch(() => setDepts([]));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!departmentId) {
      setError("Select a department.");
      return;
    }
    if (!reason.trim()) {
      setError("Reason is required (FR-4.5).");
      return;
    }
    setLoading(true);
    try {
      if (letterApi.reroute) {
        await letterApi.reroute(letterId, Number(departmentId), reason.trim());
      } else {
        const fd = new FormData();
        fd.append("department_id", departmentId);
        fd.append("reason", reason.trim());
        await api.post(`/letters/${letterId}/reroute`, fd);
      }
      setOpen(false);
      setReason("");
      onDone();
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Re-route failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base">Re-route letter</h3>
          <p className="text-xs text-gray-500">
            Use when AI or first routing was wrong. Reason is logged for audit.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium hover:bg-gray-50"
        >
          {open ? "Cancel" : "Re-route"}
        </button>
      </div>

      {open ? (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-gray-500">New department</span>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm"
              required
            >
              <option value="">Select…</option>
              {depts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {currentDepartmentId === d.id ? " (current)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-gray-500">Reason (required)</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="e.g. Content is a legal matter, not finance"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              required
            />
          </label>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          <button
            type="submit"
            disabled={loading}
            className="min-h-11 w-full rounded-lg bg-[#36A372] text-sm font-semibold text-white disabled:opacity-50"
          >
            {loading ? "Re-routing…" : "Confirm re-route"}
          </button>
        </form>
      ) : null}
    </div>
  );
}
