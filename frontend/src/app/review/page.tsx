"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { AppIcon } from "@/components/ui/AppIcon";
import { letterApi } from "@/lib/api";
import { Letter } from "@/types/letter";
import { formatDate } from "@/lib/utils";

export default function ReviewPage() {
  const [letters, setLetters] = useState<Letter[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    letterApi
      .list({ status: "pending_review" })
      .then((res) => setLetters(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return (
    <MainLayout
      title="Human Review Queue"
      subtitle="Letters requiring manual verification before routing"
    >
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        {loading ? (
          <div className="p-8 text-center text-gray-500">Loading...</div>
        ) : letters.length === 0 ? (
          <div className="p-12 text-center">
            <AppIcon icon={ClipboardCheck} size={28} className="mx-auto" />
            <p className="mt-3 text-gray-500">No letters pending human review.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {letters.map((letter) => (
              <Link
                key={letter.id}
                href={`/letters/${letter.id}`}
                className="flex items-center justify-between px-6 py-4 hover:bg-gray-50"
              >
                <div>
                  <p className="font-medium text-gray-900">{letter.reference_number}</p>
                  <p className="mt-0.5 text-sm text-gray-500">
                    {letter.subject || "No subject"} • {letter.suggested_department?.replace("_", " ")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium text-[#36A372]">
                    {letter.confidence_score
                      ? `${(parseFloat(letter.confidence_score) * 100).toFixed(0)}% confidence`
                      : "Review needed"}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-400">{formatDate(letter.created_at)}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </MainLayout>
  );
}
