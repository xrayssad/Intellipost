"use client";

import { useState } from "react";
import { CheckCircle2, Clock, Eye, FileCheck, XCircle } from "lucide-react";
import { AppIcon } from "@/components/ui/AppIcon";
import { letterApi } from "@/lib/api";
import { Letter } from "@/types/letter";

type NextStatus = {
  value: string;
  label: string;
  icon: typeof Clock;
  className: string;
};

const TRANSITIONS: Record<string, NextStatus[]> = {
  uploaded: [
    { value: "pending_review", label: "Send to Review", icon: Eye, className: "bg-[#36A372] text-white" },
  ],
  ocr_processing: [
    { value: "pending_review", label: "Send to Review", icon: Eye, className: "bg-[#36A372] text-white" },
  ],
  pending_review: [
    { value: "routed", label: "Route", icon: FileCheck, className: "bg-[#36A372] text-white" },
  ],
  routed: [
    { value: "in_review", label: "Start Review", icon: Clock, className: "bg-[#36A372] text-white" },
    { value: "actioned", label: "Mark Actioned", icon: CheckCircle2, className: "border border-[#36A372] text-[#36A372]" },
  ],
  in_review: [
    { value: "actioned", label: "Mark Actioned", icon: CheckCircle2, className: "bg-[#36A372] text-white" },
    { value: "closed", label: "Close Letter", icon: XCircle, className: "border border-red-400 text-red-600" },
  ],
  actioned: [
    { value: "closed", label: "Close Letter", icon: XCircle, className: "bg-[#36A372] text-white" },
    { value: "in_review", label: "Reopen Review", icon: Clock, className: "border border-gray-300 text-gray-700" },
  ],
  closed: [
    { value: "in_review", label: "Reopen", icon: Clock, className: "border border-gray-300 text-gray-700" },
  ],
};

export default function StatusActions({
  letter,
  onUpdated,
}: {
  letter: Letter;
  onUpdated: (l: Letter) => void;
}) {
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState("");

  const nexts = TRANSITIONS[letter.status] || [];

  async function updateStatus(newStatus: string, label: string) {
    if (!confirm(`Change status to "${label}"?`)) return;
    setLoading(newStatus);
    setError("");
    try {
      const res = await letterApi.setStatus(letter.id, newStatus);
      onUpdated(res.data);
    } catch {
      setError(`Could not update status to ${label}.`);
    } finally {
      setLoading(null);
    }
  }

  if (nexts.length === 0) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <h3 className="mb-3 font-semibold text-gray-900">Status Actions</h3>
        <p className="text-sm text-gray-500">
          No actions available for status: <span className="font-medium">{letter.status}</span>
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6">
      <h3 className="mb-3 font-semibold text-gray-900">Status Actions</h3>
      <p className="mb-4 text-xs text-gray-500">
        Current: <span className="font-medium uppercase">{letter.status.replace("_", " ")}</span>
      </p>

      {error ? (
        <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      ) : null}

      <div className="space-y-2">
        {nexts.map((n) => {
          const Icon = n.icon;
          return (
            <button
              key={n.value}
              onClick={() => updateStatus(n.value, n.label)}
              disabled={loading !== null}
              className={`flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition-opacity disabled:opacity-50 ${n.className}`}
            >
              <AppIcon icon={Icon} size={16} />
              {loading === n.value ? "Updating…" : n.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
