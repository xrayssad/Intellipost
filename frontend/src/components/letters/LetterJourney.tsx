"use client";

import { useEffect, useState } from "react";
import { Check, Circle, X } from "lucide-react";
import { letterApi, officeApi } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { getErrorMessage } from "@/types/api";

type Step = {
  key: string;
  label: string;
  detail: string;
  state: "done" | "current" | "upcoming" | "rejected";
  at?: string | null;
};

type Track = {
  current_label: string;
  can_decide: boolean;
  can_assign: boolean;
  pending_step_id: number | null;
  steps: Step[];
};

type Member = {
  id: number;
  full_name: string;
  role_label: string;
};

export default function LetterJourney({
  letterId,
  onChanged,
}: {
  letterId: number;
  onChanged?: () => void;
}) {
  const [track, setTrack] = useState<Track | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [comment, setComment] = useState("");
  const [draft, setDraft] = useState<{ assignee_id: number | ""; title: string }[]>([
    { assignee_id: "", title: "Department review" },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function load() {
    letterApi
      .track(letterId)
      .then((res) => setTrack(res.data))
      .catch((e) => setError(getErrorMessage(e, "Could not load the letter path.")));
  }

  useEffect(() => {
    load();
  }, [letterId]);

  useEffect(() => {
    if (!track?.can_assign) return;
    officeApi
      .members()
      .then((res) => setMembers(res.data))
      .catch(() => setMembers([]));
  }, [track?.can_assign]);

  async function decide(decision: "approved" | "rejected") {
    if (!track?.pending_step_id) return;
    setBusy(true);
    setError("");
    try {
      const res = await letterApi.decideApproval(letterId, track.pending_step_id, {
        decision,
        comment,
      });
      setTrack(res.data);
      setComment("");
      onChanged?.();
    } catch (e) {
      setError(getErrorMessage(e, "Could not record this decision."));
    } finally {
      setBusy(false);
    }
  }

  async function assign() {
    const steps = draft
      .filter((row) => row.assignee_id)
      .map((row) => ({ assignee_id: Number(row.assignee_id), title: row.title || "Approval" }));
    if (!steps.length) {
      setError("Choose at least one person.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await letterApi.setApprovals(letterId, steps);
      setTrack(res.data);
      onChanged?.();
    } catch (e) {
      setError(getErrorMessage(e, "Could not save the approval path."));
    } finally {
      setBusy(false);
    }
  }

  if (!track) {
    return (
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <p className="text-sm text-gray-500">{error || "Loading the letter path…"}</p>
      </section>
    );
  }

  const happened = track.steps.filter((step) => step.state !== "upcoming");

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Where this letter is</p>
          <h2 className="font-display mt-1 text-xl text-gray-900">{track.current_label}</h2>
        </div>
        <span className="rounded-full bg-[#E8F6EF] px-3 py-1 text-xs font-medium text-[#206244]">
          {track.steps.filter((step) => step.state === "done").length} of {track.steps.length} steps done
        </span>
      </div>

      <ol className="mt-6 flex gap-0 overflow-x-auto pb-1">
        {track.steps.map((step, index) => (
          <li key={step.key} className="flex min-w-[148px] flex-1 flex-col">
            <div className="flex items-center">
              <StepMark state={step.state} index={index + 1} />
              {index < track.steps.length - 1 ? (
                <span
                  className={`mx-2 h-px flex-1 ${
                    step.state === "done" ? "bg-[#36A372]" : "bg-[#E7E5E4]"
                  }`}
                />
              ) : null}
            </div>
            <p className="mt-3 pr-4 text-sm font-medium text-gray-900">{step.label}</p>
            <p className="pr-4 text-xs leading-5 text-gray-500">{step.detail}</p>
          </li>
        ))}
      </ol>

      <div className="mt-6 rounded-lg bg-[#F0EBE9] p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Path so far</p>
        <ol className="mt-3 space-y-3">
          {happened.map((step) => (
            <li key={step.key} className="flex gap-3">
              <StepMark state={step.state} index={0} compact />
              <div>
                <p className="text-sm font-medium text-gray-900">
                  {step.label}
                  <span className="ml-2 text-xs font-normal capitalize text-gray-500">{step.state}</span>
                </p>
                <p className="text-sm text-gray-600">{step.detail}</p>
                {step.at ? <p className="text-xs text-gray-400">{formatDate(step.at)}</p> : null}
              </div>
            </li>
          ))}
        </ol>
      </div>

      {track.can_decide && track.pending_step_id ? (
        <div className="mt-5 rounded-lg border border-gray-200 p-4">
          <p className="text-sm font-medium text-gray-900">Your decision</p>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            placeholder="Note for the sender and the next person"
            className="mt-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => decide("approved")}
              className="min-h-11 rounded-lg bg-[#36A372] px-4 text-sm font-medium text-white disabled:opacity-50"
            >
              Approve and send forward
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => decide("rejected")}
              className="min-h-11 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 disabled:opacity-50"
            >
              Return for correction
            </button>
          </div>
        </div>
      ) : null}

      {track.can_assign ? (
        <div className="mt-5 rounded-lg border border-gray-200 p-4">
          <p className="text-sm font-medium text-gray-900">Assign the approval path</p>
          <p className="mt-1 text-sm text-gray-500">People act in this order. The first person is asked now.</p>
          <div className="mt-3 space-y-3">
            {draft.map((row, index) => (
              <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <select
                  value={row.assignee_id}
                  onChange={(e) => {
                    const next = [...draft];
                    next[index] = { ...row, assignee_id: Number(e.target.value) };
                    setDraft(next);
                  }}
                  className="min-h-11 rounded-lg border border-gray-300 px-3 text-sm"
                >
                  <option value="">Select a person</option>
                  {members.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.full_name} · {person.role_label}
                    </option>
                  ))}
                </select>
                <input
                  value={row.title}
                  onChange={(e) => {
                    const next = [...draft];
                    next[index] = { ...row, title: e.target.value };
                    setDraft(next);
                  }}
                  className="min-h-11 rounded-lg border border-gray-300 px-3 text-sm"
                  placeholder="Step name"
                />
                <button
                  type="button"
                  onClick={() => setDraft(draft.filter((_, i) => i !== index))}
                  className="min-h-11 rounded-lg px-3 text-sm text-gray-500"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setDraft([...draft, { assignee_id: "", title: "Approval" }])}
              className="min-h-11 rounded-lg border border-gray-300 px-4 text-sm font-medium"
            >
              Add another person
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={assign}
              className="min-h-11 rounded-lg bg-[#36A372] px-4 text-sm font-medium text-white disabled:opacity-50"
            >
              Save path
            </button>
          </div>
        </div>
      ) : null}

      {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
    </section>
  );
}

function StepMark({
  state,
  index,
  compact = false,
}: {
  state: Step["state"];
  index: number;
  compact?: boolean;
}) {
  const size = compact ? "h-7 w-7" : "h-8 w-8";
  if (state === "done") {
    return (
      <span className={`inline-flex ${size} items-center justify-center rounded-full bg-[#36A372]`}>
        <Check size={14} strokeWidth={2} className="text-white" />
      </span>
    );
  }
  if (state === "rejected") {
    return (
      <span className={`inline-flex ${size} items-center justify-center rounded-full bg-red-700`}>
        <X size={14} strokeWidth={2} className="text-white" />
      </span>
    );
  }
  if (state === "current") {
    return (
      <span className={`inline-flex ${size} items-center justify-center rounded-full bg-white ring-2 ring-[#36A372]`}>
        <Circle size={12} strokeWidth={2} className="text-[#36A372]" />
      </span>
    );
  }
  return (
    <span className={`inline-flex ${size} items-center justify-center rounded-full bg-[#F0EBE9] text-xs font-medium text-gray-500`}>
      {index || ""}
    </span>
  );
}
