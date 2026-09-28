"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleCheck, Clock3, Files, Send } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { Pager, usePaged } from "@/components/ui/Pager";
import { StatGrid } from "@/components/ui/StatGrid";
import { letterApi } from "@/lib/api";
import { LetterSubject } from "@/components/letters/ConfidentialMark";
import { Letter } from "@/types/letter";
import { formatDate } from "@/lib/utils";

export default function SentPage() {
  const [letters, setLetters] = useState<Letter[]>([]);
  const [loading, setLoading] = useState(true);
  const page = usePaged(letters);

  useEffect(() => {
    letterApi
      .list({ box: "sent" })
      .then((res) => setLetters(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const waiting = letters.filter((letter) => letter.status === "pending_review").length;
  const moving = letters.filter((letter) => letter.status === "in_review" || letter.status === "routed").length;
  const done = letters.filter((letter) => letter.status === "actioned" || letter.status === "closed").length;

  return (
    <MainLayout title="Sent letters" subtitle="Follow each letter you lodged, inside your office or to another">
      <StatGrid
        items={[
          { label: "Sent", value: letters.length, icon: Send },
          { label: "Waiting for review", value: waiting, icon: Clock3 },
          { label: "In progress", value: moving, icon: Files },
          { label: "Completed", value: done, icon: CircleCheck },
        ]}
      />
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-4 py-3">Reference</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">To</th>
              <th className="px-4 py-3">Where it is</th>
              <th className="px-4 py-3">Date</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">Loading…</td></tr>
            ) : page.slice.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">You have not lodged a letter yet.</td></tr>
            ) : (
              page.slice.map((letter) => (
                <tr key={letter.id} className="border-t border-gray-100">
                  <td className="px-4 py-3">
                    <Link href={`/letters/${letter.id}`} className="ref-id font-medium text-[#36A372]">
                      {letter.reference_number}
                    </Link>
                  </td>
                  <td className="px-4 py-3"><LetterSubject letter={letter} /></td>
                  <td className="px-4 py-3 text-gray-600">{letter.receiving_institution || "—"}</td>
                  <td className="px-4 py-3 text-[#206244]">{letter.current_stage || letter.status.replaceAll("_", " ")}</td>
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
