"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CircleCheck, Clock3, Files, TriangleAlert } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { Pager, usePaged } from "@/components/ui/Pager";
import { StatGrid } from "@/components/ui/StatGrid";
import { letterApi, orgApi, api } from "@/lib/api";
import { LetterSubject } from "@/components/letters/ConfidentialMark";
import { Letter } from "@/types/letter";

type Dept = { id: number; name: string };

export default function LettersPage() {
  return (
    <Suspense fallback={<MainLayout title="All letters"><p className="text-sm text-gray-500">Loading…</p></MainLayout>}>
      <LettersScreen />
    </Suspense>
  );
}

function LettersScreen() {
  const searchParams = useSearchParams();
  const [letters, setLetters] = useState<Letter[]>([]);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [urgency, setUrgency] = useState("");

  async function load(params?: {
    q?: string;
    status?: string;
    department_id?: number;
    urgency?: string;
  }) {
    setLoading(true);
    setError("");
    try {
      const clean: Record<string, string | number> = {};
      if (params?.q) clean.q = params.q;
      if (params?.status) clean.status = params.status;
      if (params?.department_id) clean.department_id = params.department_id;
      if (params?.urgency) clean.urgency = params.urgency;
      const { data } = await letterApi.list(clean as any);
      setLetters(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(e?.response?.data?.detail || "Could not load letters.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const urlQ = searchParams.get("q");
    const urlStatus = searchParams.get("status");
    const urlUrgency = searchParams.get("urgency");
    if (urlQ) setQ(urlQ);
    if (urlStatus) setStatus(urlStatus);
    if (urlUrgency) setUrgency(urlUrgency);
    load({
      q: urlQ || undefined,
      status: urlStatus || undefined,
      urgency: urlUrgency || undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    load();
    const loadDepts = async () => {
      try {
        const r = await orgApi.departments();
        setDepts(r.data || []);
      } catch {
        try {
          const r = await api.get("/departments");
          setDepts(r.data || []);
        } catch {
          setDepts([]);
        }
      }
    };
    loadDepts();
  }, []);

  function onSearch(e: React.FormEvent) {
    e.preventDefault();
    load({
      q: q.trim() || undefined,
      status: status || undefined,
      department_id: departmentId ? Number(departmentId) : undefined,
      urgency: urgency || undefined,
    });
  }

  function onReset() {
    setQ("");
    setStatus("");
    setDepartmentId("");
    setUrgency("");
    load();
  }

  const page = usePaged(letters);
  const pending = letters.filter((letter) => letter.status === "pending_review").length;
  const moving = letters.filter((letter) => letter.status === "routed" || letter.status === "in_review").length;

  return (
    <MainLayout title="All letters" subtitle="Letters inside this organization">
      <StatGrid
        items={[
          { label: "Showing", value: letters.length, icon: Files },
          { label: "Pending review", value: pending, icon: Clock3 },
          { label: "In progress", value: moving, icon: CircleCheck },
          { label: "Urgent", value: letters.filter((letter) => letter.urgency === "high" || letter.urgency === "critical").length, icon: TriangleAlert },
        ]}
      />
      <form
        onSubmit={onSearch}
        className="mb-5 grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <label className="text-sm lg:col-span-2">
          <span className="mb-1 block text-xs font-medium text-gray-500">Search</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Reference, subject, sender, content…"
            className="min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs font-medium text-gray-500">Status</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm"
          >
            <option value="">All</option>
            <option value="pending_review">Pending review</option>
            <option value="routed">Routed</option>
            <option value="in_review">In review</option>
            <option value="actioned">Actioned</option>
            <option value="closed">Closed</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs font-medium text-gray-500">Department</span>
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm"
          >
            <option value="">All</option>
            {depts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs font-medium text-gray-500">Urgency</span>
          <select
            value={urgency}
            onChange={(e) => setUrgency(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm"
          >
            <option value="">All</option>
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </label>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-5">
          <button
            type="submit"
            className="min-h-11 rounded-lg bg-[#36A372] px-5 text-sm font-semibold text-white"
          >
            Apply filters
          </button>
          <button
            type="button"
            onClick={onReset}
            className="min-h-11 rounded-lg border border-gray-300 px-4 text-sm font-medium"
          >
            Reset
          </button>
        </div>
      </form>

      {loading ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : error ? (
        <p className="rounded-xl border bg-white p-4 text-sm text-red-700">{error}</p>
      ) : letters.length === 0 ? (
        <p className="rounded-xl border bg-white p-8 text-center text-sm text-gray-500">
          No letters match these filters.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-4 py-3 font-medium">Reference</th>
                <th className="px-4 py-3 font-medium">Subject</th>
                <th className="px-4 py-3 font-medium">Department</th>
                <th className="px-4 py-3 font-medium">Urgency</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {page.slice.map((letter) => (
                <tr key={letter.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <Link
                      href={`/letters/${letter.id}`}
                      className="ref-id font-medium text-[#36A372] hover:underline"
                    >
                      {letter.reference_number}
                    </Link>
                  </td>
                  <td className="max-w-xs px-4 py-3"><LetterSubject letter={letter} /></td>
                  <td className="px-4 py-3">
                    {letter.confirmed_department || letter.suggested_department || "—"}
                  </td>
                  <td className="px-4 py-3 capitalize">{letter.urgency}</td>
                  <td className="px-4 py-3 capitalize">
                    {letter.status?.replace(/_/g, " ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager {...page} onPage={page.setPage} />
        </div>
      )}
    </MainLayout>
  );
}
