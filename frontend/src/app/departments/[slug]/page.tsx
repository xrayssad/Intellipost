"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CircleCheck, Clock3, Files, TriangleAlert } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { Pager, usePaged } from "@/components/ui/Pager";
import { StatGrid } from "@/components/ui/StatGrid";
import { letterApi, orgApi } from "@/lib/api";
import { LetterSubject } from "@/components/letters/ConfidentialMark";
import { Letter } from "@/types/letter";
import { formatDate } from "@/lib/utils";
import { getErrorMessage } from "@/types/api";

type Department = { id: number; name: string; description?: string | null };

function slugify(name: string) {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export default function DepartmentDeskPage() {
  const { slug } = useParams<{ slug: string }>();
  const [dept, setDept] = useState<Department | null>(null);
  const [missing, setMissing] = useState(false);
  const [letters, setLetters] = useState<Letter[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const res = await orgApi.departments();
        const rows: Department[] = res.data || [];
        const numeric = Number(slug);
        const found = Number.isFinite(numeric) && String(numeric) === slug
          ? rows.find((row) => row.id === numeric)
          : rows.find((row) => slugify(row.name) === slug);
        if (!found) {
          if (!cancelled) setMissing(true);
          return;
        }
        if (!cancelled) setDept(found);
        const lettersRes = await letterApi.list({ department_id: found.id });
        const rowsLetters: Letter[] = Array.isArray(lettersRes.data) ? lettersRes.data : [];
        const mine = rowsLetters.filter(
          (letter) =>
            letter.confirmed_department_id === found.id ||
            (!letter.confirmed_department_id && letter.suggested_department_id === found.id),
        );
        if (!cancelled) setLetters(mine);
      } catch (e) {
        if (!cancelled) setError(getErrorMessage(e, "Could not open this department."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const page = usePaged(letters);
  const moving = letters.filter((letter) => letter.status === "in_review" || letter.status === "routed").length;
  const done = letters.filter((letter) => letter.status === "actioned" || letter.status === "closed").length;
  const urgent = letters.filter((letter) => letter.urgency === "high" || letter.urgency === "critical").length;

  if (missing) {
    return (
      <MainLayout title="Department">
        <p className="text-sm text-gray-500">
          This department is not in your organization. The organization admin adds departments under Users.
        </p>
      </MainLayout>
    );
  }

  return (
    <MainLayout
      title={dept?.name || "Department"}
      subtitle={dept?.description || "Incoming letters for this department"}
    >
      <StatGrid
        items={[
          { label: "Letters", value: letters.length, icon: Files },
          { label: "In progress", value: moving, icon: Clock3 },
          { label: "Completed", value: done, icon: CircleCheck },
          { label: "Urgent", value: urgent, icon: TriangleAlert },
        ]}
      />
      {error ? <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-4 py-3">Reference</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">From</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Where it is</th>
              <th className="px-4 py-3">Date</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">Loading…</td></tr>
            ) : page.slice.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">No letters have been routed to this department yet.</td></tr>
            ) : (
              page.slice.map((letter) => (
                <tr key={letter.id} className="border-t border-gray-100">
                  <td className="px-4 py-3">
                    <Link href={`/letters/${letter.id}`} className="ref-id font-medium text-[#36A372]">
                      {letter.reference_number}
                    </Link>
                  </td>
                  <td className="px-4 py-3"><LetterSubject letter={letter} /></td>
                  <td className="px-4 py-3 text-gray-600">{letter.source_institution || letter.sender_name || "—"}</td>
                  <td className="px-4 py-3 capitalize">{letter.status.replaceAll("_", " ")}</td>
                  <td className="px-4 py-3 text-[#206244]">{letter.current_stage || "—"}</td>
                  <td className="px-4 py-3 text-gray-500">{formatDate(letter.created_at)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <Pager {...page} onPage={page.setPage} />
      </div>
    </MainLayout>
  );
}
