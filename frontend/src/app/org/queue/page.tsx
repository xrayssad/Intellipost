"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleCheck, Clock3, ListChecks, TriangleAlert } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { Pager, usePaged } from "@/components/ui/Pager";
import { StatGrid } from "@/components/ui/StatGrid";
import { letterApi } from "@/lib/api";
import { LetterSubject } from "@/components/letters/ConfidentialMark";
import { Letter } from "@/types/letter";
import { formatDate } from "@/lib/utils";

export default function ApprovalQueuePage() {
  const [letters, setLetters] = useState<Letter[]>([]);
  const [loading, setLoading] = useState(true);
  const page = usePaged(letters);

  useEffect(() => {
    letterApi
      .list({ box: "approvals" })
      .then((res) => setLetters(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const urgent = letters.filter((letter) => letter.urgency === "high" || letter.urgency === "critical").length;

  return (
    <MainLayout title="My approvals" subtitle="Letters waiting for your signature">
      <StatGrid
        items={[
          { label: "Waiting for you", value: letters.length, icon: ListChecks },
          { label: "Urgent", value: urgent, icon: TriangleAlert },
          { label: "In review", value: letters.filter((letter) => letter.status === "in_review").length, icon: Clock3 },
          { label: "Ready to close", value: letters.filter((letter) => letter.status === "actioned").length, icon: CircleCheck },
        ]}
      />
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-4 py-3">Reference</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Current step</th>
              <th className="px-4 py-3">Date</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">Loading…</td></tr>
            ) : page.slice.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">Nothing is waiting for you.</td></tr>
            ) : (
              page.slice.map((letter) => (
                <tr key={letter.id} className="border-t border-gray-100">
                  <td className="px-4 py-3">
                    <Link href={`/letters/${letter.id}`} className="ref-id font-medium text-[#36A372]">
                      {letter.reference_number}
                    </Link>
                  </td>
                  <td className="px-4 py-3"><LetterSubject letter={letter} /></td>
                  <td className="px-4 py-3 text-[#206244]">{letter.current_stage || letter.status}</td>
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
