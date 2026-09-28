"use client";

import { useEffect, useState } from "react";
import { Building2, CircleCheck, Clock3, Trash2 } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { Modal } from "@/components/ui/Modal";
import { Pager, usePaged } from "@/components/ui/Pager";
import { StatGrid } from "@/components/ui/StatGrid";
import { Tabs } from "@/components/ui/Tabs";
import { adminApi } from "@/lib/api";
import { getErrorMessage } from "@/types/api";
import { formatDate } from "@/lib/utils";

type Org = {
  id: number;
  name: string;
  description?: string | null;
  location?: string | null;
  status: string;
  review_note?: string | null;
  created_at?: string | null;
  admin: { full_name: string; email: string } | null;
};

const TABS = [
  { id: "pending", label: "Pending" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
  { id: "deleted", label: "Removed" },
];

export default function OrganizationsPage() {
  const [rows, setRows] = useState<Org[]>([]);
  const [all, setAll] = useState<Org[]>([]);
  const [tab, setTab] = useState("pending");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Org | null>(null);
  const [rejecting, setRejecting] = useState<Org | null>(null);

  function load(status = tab) {
    setLoading(true);
    setError("");
    Promise.all([adminApi.organizations(status), adminApi.organizations()])
      .then(([filtered, everything]) => {
        setRows(filtered.data);
        setAll(everything.data);
      })
      .catch((e) => setError(getErrorMessage(e, "Could not load organizations.")))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load("pending");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const page = usePaged(rows);
  const count = (status: string) => all.filter((org) => org.status === status).length;

  async function approve(org: Org) {
    setError("");
    try {
      await adminApi.approveOrganization(org.id);
      load();
    } catch (e) {
      setError(getErrorMessage(e, "Could not approve the organization."));
    }
  }

  async function remove(org: Org) {
    if (!window.confirm(`Remove ${org.name} from the platform? They will not be able to sign in.`)) return;
    setError("");
    try {
      await adminApi.deleteOrganization(org.id);
      load();
    } catch (e) {
      setError(getErrorMessage(e, "Could not remove the organization."));
    }
  }

  return (
    <MainLayout title="Organizations" subtitle="Approve who may join. Their letters stay private.">
      <StatGrid
        items={[
          { label: "Pending", value: count("pending"), icon: Clock3 },
          { label: "Approved", value: count("approved"), icon: CircleCheck },
          { label: "Registered", value: all.length, icon: Building2 },
          { label: "Removed", value: count("deleted"), icon: Trash2 },
        ]}
      />
      <div className="mb-4">
        <Tabs
          tabs={TABS}
          value={tab}
          onChange={(id) => {
            setTab(id);
            page.setPage(1);
            load(id);
          }}
        />
      </div>
      {error ? <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-4 py-3">Organization</th>
              <th className="px-4 py-3">Registrant</th>
              <th className="px-4 py-3">Submitted</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">Loading…</td></tr>
            ) : page.slice.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">Nothing in this list.</td></tr>
            ) : (
              page.slice.map((org) => (
                <tr key={org.id} className="border-t border-gray-100 align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900">{org.name}</p>
                    <p className="text-xs text-gray-500">{org.location || "No location"}</p>
                    <p className="mt-1 max-w-sm text-xs text-gray-600">{org.description || "No description"}</p>
                    {org.review_note ? <p className="mt-1 text-xs text-red-700">{org.review_note}</p> : null}
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {org.admin ? (
                      <>
                        <p>{org.admin.full_name}</p>
                        <p className="text-xs text-gray-500">{org.admin.email}</p>
                      </>
                    ) : (
                      "Not assigned"
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-500">{org.created_at ? formatDate(org.created_at) : "—"}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex flex-wrap justify-end gap-2">
                      {org.status === "pending" ? (
                        <>
                          <Action onClick={() => approve(org)}>Approve</Action>
                          <Action onClick={() => setRejecting(org)}>Reject</Action>
                        </>
                      ) : null}
                      {org.status !== "deleted" ? <Action onClick={() => setEditing(org)}>Edit</Action> : null}
                      {org.status === "approved" || org.status === "pending" || org.status === "rejected" ? (
                        <Action onClick={() => remove(org)}>Remove</Action>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <Pager {...page} onPage={page.setPage} />
      </div>
      <Modal title="Edit organization" open={!!editing} onClose={() => setEditing(null)}>
        {editing ? (
          <EditForm
            org={editing}
            onDone={() => {
              setEditing(null);
              load();
            }}
          />
        ) : null}
      </Modal>
      <Modal title="Reject request" open={!!rejecting} onClose={() => setRejecting(null)}>
        {rejecting ? (
          <RejectForm
            org={rejecting}
            onDone={() => {
              setRejecting(null);
              load();
            }}
          />
        ) : null}
      </Modal>
    </MainLayout>
  );
}

function Action({ children, onClick }: { children: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="text-sm font-medium text-[#206244]">
      {children}
    </button>
  );
}

function EditForm({ org, onDone }: { org: Org; onDone: () => void }) {
  const [name, setName] = useState(org.name);
  const [description, setDescription] = useState(org.description || "");
  const [location, setLocation] = useState(org.location || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await adminApi.updateOrganization(org.id, { name, description, location });
      onDone();
    } catch (err) {
      setError(getErrorMessage(err, "Could not save the organization."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Name" value={name} onChange={setName} />
      <Field label="Description" value={description} onChange={setDescription} />
      <Field label="Location" value={location} onChange={setLocation} />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <button disabled={saving} className="h-11 w-full rounded-lg bg-[#36A372] text-sm font-medium text-white disabled:opacity-50">
        {saving ? "Saving…" : "Save"}
      </button>
    </form>
  );
}

function RejectForm({ org, onDone }: { org: Org; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await adminApi.rejectOrganization(org.id, note);
      onDone();
    } catch (err) {
      setError(getErrorMessage(err, "Could not reject the request."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="text-sm text-gray-600">{org.name} will not be able to sign in. They see this note when they try.</p>
      <label className="mt-3 block text-sm font-medium">
        Note
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal"
        />
      </label>
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
      <button disabled={saving} className="mt-4 h-11 w-full rounded-lg bg-[#36A372] text-sm font-medium text-white disabled:opacity-50">
        {saving ? "Saving…" : "Reject request"}
      </button>
    </form>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-sm font-medium text-gray-800">
      {label}
      <input
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal"
      />
    </label>
  );
}
