"use client";

import { useEffect, useState } from "react";
import { ListChecks, Plus, Users } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { Modal } from "@/components/ui/Modal";
import { Pager, usePaged } from "@/components/ui/Pager";
import { StatGrid } from "@/components/ui/StatGrid";
import { officeApi } from "@/lib/api";
import { getErrorMessage } from "@/types/api";

type Member = { id: number; full_name: string; role_label: string };
type Step = { assignee_id: number; assignee_name?: string; title: string };
type Draft = { assignee_id: number | ""; title: string };

export default function WorkflowPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [draft, setDraft] = useState<Draft[]>([{ assignee_id: "", title: "Department review" }]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const page = usePaged(steps);

  function load() {
    Promise.all([officeApi.members(), officeApi.workflow()])
      .then(([people, path]) => {
        setMembers(people.data);
        setSteps(path.data);
        if (path.data.length) {
          setDraft(path.data.map((step) => ({ assignee_id: step.assignee_id, title: step.title })));
        }
      })
      .catch((e) => setError(getErrorMessage(e, "Could not load the approval path.")))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <MainLayout title="Approval path" subtitle="Head of organization sets who must sign, and in which order">
      <StatGrid
        items={[
          { label: "Steps", value: steps.length, icon: ListChecks },
          { label: "People who can sign", value: members.length, icon: Users },
          { label: "First signer set", value: steps.length ? 1 : 0, icon: ListChecks },
          { label: "Open seats", value: members.length, icon: Users },
        ]}
      />

      <div className="mb-4 flex justify-end">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#36A372] px-4 text-sm font-medium text-white"
        >
          <Plus size={16} /> {steps.length ? "Edit approval path" : "Set approval path"}
        </button>
      </div>

      {error ? <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Person</th>
              <th className="px-4 py-3">What they check</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={3} className="px-4 py-8 text-center text-gray-500">Loading…</td></tr>
            ) : page.slice.length === 0 ? (
              <tr><td colSpan={3} className="px-4 py-8 text-center text-gray-500">No approval path yet. Set one so routed letters know who signs.</td></tr>
            ) : (
              page.slice.map((step, index) => (
                <tr key={`${step.assignee_id}-${index}`} className="border-t border-gray-100">
                  <td className="px-4 py-3">{(page.page - 1) * 8 + index + 1}</td>
                  <td className="px-4 py-3 font-medium text-gray-900">{step.assignee_name || "Unassigned"}</td>
                  <td className="px-4 py-3 text-gray-600">{step.title}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <Pager {...page} onPage={page.setPage} />
      </div>

      <Modal title="Approval path" open={open} onClose={() => setOpen(false)}>
        <PathForm
          members={members}
          draft={draft}
          onDraft={setDraft}
          onDone={(saved) => {
            setSteps(saved);
            setOpen(false);
          }}
        />
      </Modal>
    </MainLayout>
  );
}

function PathForm({
  members,
  draft,
  onDraft,
  onDone,
}: {
  members: Member[];
  draft: Draft[];
  onDraft: (steps: Draft[]) => void;
  onDone: (steps: Step[]) => void;
}) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const payload = draft
      .filter((step) => step.assignee_id)
      .map((step) => ({ assignee_id: Number(step.assignee_id), title: step.title || "Approval" }));
    if (!payload.length) {
      setError("Add at least one person.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await officeApi.saveWorkflow(payload);
      onDone(res.data);
    } catch (err) {
      setError(getErrorMessage(err, "Could not save the approval path."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save}>
      <p className="text-sm text-gray-600">People act in this order. New routed letters follow this path.</p>
      <div className="mt-4 space-y-3">
        {draft.map((step, index) => (
          <div key={index} className="grid gap-2">
            <select
              value={step.assignee_id}
              onChange={(e) => {
                const next = [...draft];
                next[index] = { ...step, assignee_id: Number(e.target.value) };
                onDraft(next);
              }}
              className="min-h-11 rounded-lg border border-gray-300 px-3 text-sm"
            >
              <option value="">Select a person</option>
              {members.map((person) => (
                <option key={person.id} value={person.id}>
                  {index + 1}. {person.full_name} · {person.role_label}
                </option>
              ))}
            </select>
            <input
              value={step.title}
              onChange={(e) => {
                const next = [...draft];
                next[index] = { ...step, title: e.target.value };
                onDraft(next);
              }}
              className="min-h-11 rounded-lg border border-gray-300 px-3 text-sm"
              placeholder="What this person checks"
            />
          </div>
        ))}
      </div>
      {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onDraft([...draft, { assignee_id: "", title: "Approval" }])}
          className="min-h-11 rounded-lg border border-gray-300 px-4 text-sm font-medium"
        >
          Add a person
        </button>
        <button disabled={saving} className="min-h-11 rounded-lg bg-[#36A372] px-4 text-sm font-medium text-white disabled:opacity-50">
          {saving ? "Saving…" : "Save path"}
        </button>
      </div>
    </form>
  );
}
