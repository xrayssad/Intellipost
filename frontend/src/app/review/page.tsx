"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardCheck, Clock3, Files, TriangleAlert } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { Pager, usePaged } from "@/components/ui/Pager";
import { StatGrid } from "@/components/ui/StatGrid";
import { letterApi } from "@/lib/api";
import { LetterSubject } from "@/components/letters/ConfidentialMark";
import { Letter } from "@/types/letter";
import { formatDate } from "@/lib/utils";

export default function ReviewPage() {
  const [letters, setLetters] = useState<Letter[]>([]);
  const [loading, setLoading] = useState(true);
  const page = usePaged(letters);

  useEffect(() => {
    letterApi
      .list({ status: "pending_review" })
      .then((res) => setLetters(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const urgent = letters.filter((letter) => letter.urgency === "high" || letter.urgency === "critical").length;
  const suggested = letters.filter((letter) => letter.suggested_department_id).length;

  return (
    <MainLayout title="Human review" subtitle="Letters in this organization that still need a person to confirm the department">
      <StatGrid
        items={[
          { label: "Waiting", value: letters.length, icon: ClipboardCheck },
          { label: "With a suggestion", value: suggested, icon: Files },
          { label: "No matching department", value: letters.length - suggested, icon: Clock3 },
          { label: "Urgent", value: urgent, icon: TriangleAlert },
        ]}
      />
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-4 py-3">Reference</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Suggested department</th>
              <th className="px-4 py-3">From</th>
              <th className="px-4 py-3">Date</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">Loading…</td></tr>
            ) : page.slice.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">No letters are waiting for review.</td></tr>
            ) : (
              page.slice.map((letter) => (
                <tr key={letter.id} className="border-t border-gray-100">
                  <td className="px-4 py-3">
                    <Link href={`/letters/${letter.id}`} className="ref-id font-medium text-[#36A372]">
                      {letter.reference_number}
                    </Link>
                  </td>
                  <td className="px-4 py-3"><LetterSubject letter={letter} /></td>
                  <td className="px-4 py-3">{letter.suggested_department || "None — choose a department"}</td>
                  <td className="px-4 py-3 text-gray-600">{letter.source_institution || letter.sender_name || "—"}</td>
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
