"use client";

import { useEffect, useState } from "react";
import { Building2, Landmark, Plus, Users } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { Modal } from "@/components/ui/Modal";
import { Pager, usePaged } from "@/components/ui/Pager";
import { StatGrid } from "@/components/ui/StatGrid";
import { Tabs } from "@/components/ui/Tabs";
import { adminApi } from "@/lib/api";
import { getErrorMessage } from "@/types/api";

type Org = {
  id: number;
  name: string;
  address?: string | null;
  admin: { id: number; full_name: string; email: string } | null;
  departments: { id: number; name: string; description?: string | null }[];
  letters_received?: number;
  letters_sent?: number;
};

type DeptRow = { id: number; name: string; description?: string | null; orgId: number; orgName: string };

export default function OrganizationsPage() {
  const [rows, setRows] = useState<Org[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("organizations");
  const [orgOpen, setOrgOpen] = useState(false);
  const [deptOpen, setDeptOpen] = useState(false);
  const [deptOrgId, setDeptOrgId] = useState<number | "">("");

  function load() {
    adminApi
      .organizations()
      .then((res) => setRows(res.data))
      .catch((e) => setError(getErrorMessage(e, "Could not load organizations.")))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  const departments: DeptRow[] = rows.flatMap((org) =>
    org.departments.map((dept) => ({
      id: dept.id,
      name: dept.name,
      description: dept.description,
      orgId: org.id,
      orgName: org.name,
    })),
  );
  const orgPage = usePaged(rows);
  const deptPage = usePaged(departments);

  return (
    <MainLayout title="Organizations" subtitle="Platform admin creates each organization and the admin who runs it">
      <StatGrid
        items={[
          { label: "Organizations", value: rows.length, icon: Building2 },
          { label: "With an admin", value: rows.filter((org) => org.admin).length, icon: Users },
          { label: "Departments", value: departments.length, icon: Landmark },
          { label: "Without departments", value: rows.filter((org) => org.departments.length === 0).length, icon: Building2 },
        ]}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: "organizations", label: "Organizations" },
            { id: "departments", label: "Departments" },
          ]}
          value={tab}
          onChange={(id) => {
            setTab(id);
            orgPage.setPage(1);
            deptPage.setPage(1);
          }}
        />
        {tab === "organizations" ? (
          <button
            type="button"
            onClick={() => setOrgOpen(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#36A372] px-4 text-sm font-medium text-white"
          >
            <Plus size={16} /> New organization
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDeptOrgId(rows[0]?.id ?? "");
              setDeptOpen(true);
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#36A372] px-4 text-sm font-medium text-white"
          >
            <Plus size={16} /> Add department
          </button>
        )}
      </div>

      {error ? <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        {tab === "organizations" ? (
          <>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Organization</th>
                  <th className="px-4 py-3">Admin</th>
                  <th className="px-4 py-3">Departments</th>
                  <th className="px-4 py-3">Received</th>
                  <th className="px-4 py-3">Sent out</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">Loading…</td></tr>
                ) : orgPage.slice.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">No organizations yet.</td></tr>
                ) : (
                  orgPage.slice.map((org) => (
                    <tr key={org.id} className="border-t border-gray-100">
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-900">{org.name}</p>
                        <p className="text-xs text-gray-500">{org.address || "No address"}</p>
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {org.admin ? `${org.admin.full_name} · ${org.admin.email}` : "Not assigned"}
                      </td>
                      <td className="px-4 py-3">{org.departments.length}</td>
                      <td className="px-4 py-3">{org.letters_received ?? 0}</td>
                      <td className="px-4 py-3">{org.letters_sent ?? 0}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setDeptOrgId(org.id);
                            setDeptOpen(true);
                          }}
                          className="text-sm font-medium text-[#206244]"
                        >
                          Add department
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <Pager {...orgPage} onPage={orgPage.setPage} />
          </>
        ) : (
          <>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Organization</th>
                  <th className="px-4 py-3">What it handles</th>
                </tr>
              </thead>
              <tbody>
                {deptPage.slice.length === 0 ? (
                  <tr><td colSpan={3} className="px-4 py-8 text-center text-gray-500">No departments yet.</td></tr>
                ) : (
                  deptPage.slice.map((dept) => (
                    <tr key={`${dept.orgId}-${dept.id}`} className="border-t border-gray-100">
                      <td className="px-4 py-3 font-medium text-gray-900">{dept.name}</td>
                      <td className="px-4 py-3">{dept.orgName}</td>
                      <td className="px-4 py-3 text-gray-600">{dept.description || "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <Pager {...deptPage} onPage={deptPage.setPage} />
          </>
        )}
      </div>

      <Modal title="New organization" open={orgOpen} onClose={() => setOrgOpen(false)}>
        <CreateOrganizationForm
          onDone={() => {
            setOrgOpen(false);
            load();
          }}
        />
      </Modal>
      <Modal title="Add department" open={deptOpen} onClose={() => setDeptOpen(false)}>
        <AddDepartmentForm
          organizations={rows}
          orgId={deptOrgId}
          onOrgId={setDeptOrgId}
          onDone={() => {
            setDeptOpen(false);
            load();
          }}
        />
      </Modal>
    </MainLayout>
  );
}

function CreateOrganizationForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [adminName, setAdminName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await adminApi.createOrganization({
        name,
        address,
        admin_full_name: adminName,
        admin_email: email,
        admin_password: password,
      });
      onDone();
    } catch (err) {
      setError(getErrorMessage(err, "Could not create the organization."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <Field label="Organization name" value={name} onChange={setName} />
      <Field label="Address" value={address} onChange={setAddress} optional />
      <Field label="Admin full name" value={adminName} onChange={setAdminName} />
      <Field label="Admin email" value={email} onChange={setEmail} type="email" />
      <Field label="Temporary password" value={password} onChange={setPassword} type="password" />
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
      <button disabled={saving} className="mt-4 min-h-11 w-full rounded-lg bg-[#36A372] text-sm font-medium text-white disabled:opacity-50">
        {saving ? "Saving…" : "Create organization"}
      </button>
    </form>
  );
}

function AddDepartmentForm({
  organizations,
  orgId,
  onOrgId,
  onDone,
}: {
  organizations: Org[];
  orgId: number | "";
  onOrgId: (id: number | "") => void;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!orgId) return;
    setSaving(true);
    setError("");
    try {
      await adminApi.createOrganizationDepartment(Number(orgId), { name, description });
      onDone();
    } catch (err) {
      setError(getErrorMessage(err, "Could not add the department."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label className="block text-sm font-medium">
        Organization
        <select
          value={orgId}
          onChange={(e) => onOrgId(Number(e.target.value))}
          className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal"
        >
          {organizations.map((org) => (
            <option key={org.id} value={org.id}>{org.name}</option>
          ))}
        </select>
      </label>
      <Field label="Department name" value={name} onChange={setName} />
      <Field label="What this office handles" value={description} onChange={setDescription} optional />
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
      <button disabled={saving || !orgId} className="mt-4 min-h-11 w-full rounded-lg bg-[#36A372] text-sm font-medium text-white disabled:opacity-50">
        {saving ? "Saving…" : "Add department"}
      </button>
    </form>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  optional = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  optional?: boolean;
}) {
  return (
    <label className="mt-3 block text-sm font-medium text-gray-800">
      {label}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={!optional}
        className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal"
      />
    </label>
  );
}
