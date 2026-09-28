"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import MainLayout from "@/components/layout/MainLayout";
import { letterApi } from "@/lib/api";
import { Letter } from "@/types/letter";
import { formatDate } from "@/lib/utils";

export default function SentPage() {
  const [letters, setLetters] = useState<Letter[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    letterApi
      .list()
      .then((res) => setLetters(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return (
    <MainLayout title="My letters" subtitle="Items lodged from originating offices">
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        {loading ? (
          <p className="p-8 text-center text-sm text-gray-500">Loading…</p>
        ) : letters.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">You have not lodged a letter yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {letters.map((letter) => (
              <li key={letter.id}>
                <Link href={`/letters/${letter.id}`} className="flex items-center justify-between px-5 py-4">
                  <div>
                    <p className="ref-id font-medium text-[#36A372]">{letter.reference_number}</p>
                    <p className="text-sm text-gray-600">{letter.subject || "No subject"}</p>
                  </div>
                  <p className="text-xs capitalize text-gray-500">{letter.status.replace("_", " ")} · {formatDate(letter.created_at)}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </MainLayout>
  );
}
