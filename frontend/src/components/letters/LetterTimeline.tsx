"use client";

import { useEffect, useState } from "react";
import { Activity, Brain, FileCheck, FileUp, MessageSquare, Send } from "lucide-react";
import { AppIcon } from "@/components/ui/AppIcon";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/utils";

type RoutingEntry = {
  id: number;
  action: string;
  from_department_id: number | null;
  to_department_id: number | null;
  reason: string | null;
  actor_id: number | null;
  actor_name: string | null;
  created_at: string;
};

type AuditEntry = {
  id: number;
  action: string;
  metadata: Record<string, unknown> | null;
  actor_id: number | null;
  actor_name: string | null;
  created_at: string;
};

type Timeline = {
  routing: RoutingEntry[];
  audit: AuditEntry[];
};

const ICONS: Record<string, typeof FileUp> = {
  upload_ocr: FileUp,
  classify: Brain,
  ai_suggested: Brain,
  registrar_confirmed: FileCheck,
  route: Send,
  overridden: Send,
  re_routed: Send,
  status_change: Activity,
  response_added: MessageSquare,
};

const LABELS: Record<string, string> = {
  upload_ocr: "Letter uploaded & OCR processed",
  classify: "AI classified the letter",
  ai_suggested: "AI suggested a department",
  registrar_confirmed: "Registrar confirmed routing",
  route: "Letter routed",
  overridden: "Registrar overrode AI suggestion",
  re_routed: "Letter re-routed",
  status_change: "Status updated",
  response_added: "Response added",
};

type MergedEntry = {
  id: string;
  action: string;
  actor_name: string | null;
  created_at: string;
  detail?: string;
};

export default function LetterTimeline({ letterId }: { letterId: number }) {
  const [entries, setEntries] = useState<MergedEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const { data } = await api.get<Timeline>(
          `/audit/letters/${letterId}/timeline`,
        );
        const merged: MergedEntry[] = [
          ...data.routing.map((r) => ({
            id: `r-${r.id}`,
            action: r.action,
            actor_name: r.actor_name,
            created_at: r.created_at,
            detail: r.reason || undefined,
          })),
          ...data.audit.map((a) => ({
            id: `a-${a.id}`,
            action: a.action,
            actor_name: a.actor_name,
            created_at: a.created_at,
            detail:
              a.metadata && typeof a.metadata === "object"
                ? Object.entries(a.metadata)
                    .map(([k, v]) => `${k}: ${String(v).slice(0, 60)}`)
                    .join(" · ")
                : undefined,
          })),
        ].sort(
          (a, b) =>
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
        );
        setEntries(merged);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [letterId]);

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6">
      <div className="mb-4 flex items-center gap-2">
        <AppIcon icon={Activity} size={20} />
        <h3 className="font-semibold text-gray-900">Timeline</h3>
      </div>

      {loading ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : entries.length === 0 ? (
        <p className="text-sm text-gray-400">No activity yet.</p>
      ) : (
        <ol className="relative space-y-5 border-l-2 border-[#E8F6EF] pl-5">
          {entries.map((e) => {
            const Icon = ICONS[e.action] || Activity;
            return (
              <li key={e.id} className="relative">
                <span className="absolute -left-[30px] flex h-6 w-6 items-center justify-center rounded-full bg-[#E8F6EF]">
                  <AppIcon icon={Icon} size={12} className="text-[#206244]" />
                </span>
                <p className="text-sm font-medium text-gray-900">
                  {LABELS[e.action] || e.action}
                </p>
                {e.detail ? (
                  <p className="mt-0.5 text-xs text-gray-500">{e.detail}</p>
                ) : null}
                <p className="mt-1 text-xs text-gray-400">
                  {e.actor_name || "System"} · {formatDate(e.created_at)}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
