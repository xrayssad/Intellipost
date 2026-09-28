"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send, FileUp, LoaderCircle } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { AppIcon } from "@/components/ui/AppIcon";
import { letterApi } from "@/lib/api";
import { useSession } from "@/components/session-provider";
import { DEPARTMENTS } from "@/lib/org";
import { getErrorMessage } from "@/types/api";

export default function SendPage() {
  const router = useRouter();
  const { session } = useSession();
  const [file, setFile] = useState<File | null>(null);
  const [fromOffice, setFromOffice] = useState(session.officeName);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!file) {
      setError("Attach the letter file (PDF or scan).");
      return;
    }
    setLoading(true);
    setError("");
    const formData = new FormData();
    formData.append("file", file);
    formData.append("require_human_check", "false");
    try {
      const res = await letterApi.upload(formData);
      router.push(`/letters/${res.data.id}`);
    } catch (e: unknown) {
      setError(getErrorMessage(e, "Could not lodge the letter."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <MainLayout title="Send official letter" subtitle={`From ${fromOffice}`}>
      <div className="mx-auto max-w-2xl rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
        <p className="text-sm text-gray-600">
          Any office can lodge a memo, inquiry or instruction. The model reads
          the content and proposes the receiving department. The registry still
          sees it on the central dashboard.
        </p>

        <label className="mt-5 block text-sm font-medium">
          Originating office
          <select
            value={fromOffice}
            onChange={(e) => setFromOffice(e.target.value)}
            className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm"
          >
            <option>Any ministry / agency</option>
            {DEPARTMENTS.map((d) => (
              <option key={d.slug}>{d.office}</option>
            ))}
          </select>
        </label>

        <label className="mt-5 flex cursor-pointer flex-col items-center rounded-lg border border-dashed border-gray-300 px-4 py-8 text-center">
          <AppIcon icon={FileUp} size={28} />
          <p className="mt-3 text-sm font-medium">
            {file ? file.name : "Attach PDF or scanned letter"}
          </p>
          <input
            type="file"
            className="hidden"
            accept=".pdf,.jpg,.jpeg,.png,.tiff,.bmp"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
        </label>

        {error ? (
          <p className="mt-3 text-sm text-gray-700">{error}</p>
        ) : null}

        <button
          onClick={submit}
          disabled={loading}
          className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#36A372] font-medium text-white disabled:opacity-50"
        >
          {loading ? (
            <AppIcon
              icon={LoaderCircle}
              size={18}
              className="animate-spin text-white"
            />
          ) : (
            <AppIcon icon={Send} size={18} className="text-white" />
          )}
          Lodge for AI routing
        </button>
      </div>
    </MainLayout>
  );
}
