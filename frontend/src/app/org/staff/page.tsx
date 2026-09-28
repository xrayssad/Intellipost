"use client";

import { useEffect, useState } from "react";
import { Building2, Plus, Shield, UserRound, Users } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { Modal } from "@/components/ui/Modal";
import { Pager, usePaged } from "@/components/ui/Pager";
import { StatGrid } from "@/components/ui/StatGrid";
import { Tabs } from "@/components/ui/Tabs";
import { officeApi } from "@/lib/api";
import { getErrorMessage } from "@/types/api";

type Staff = {
  id: number;
  full_name: string;
  email: string;
  role: string;
  department_id: number | null;
};

type Department = { id: number; name: string; description?: string | null };

const ROLE: Record<string, string> = {
  org_head: "Head of organization",
  department_head: "Head of department",
  officer: "Staff",
  auditor: "Auditor",
  registrar: "Registrar",
};

export default function StaffPage() {
  const [rows, setRows] = useState<Staff[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("people");
  const [personOpen, setPersonOpen] = useState(false);
  const [deptOpen, setDeptOpen] = useState(false);

  function load() {
    Promise.all([officeApi.staff(), officeApi.departments()])
      .then(([staff, depts]) => {
        setRows(staff.data);
        setDepartments(depts.data);
      })
      .catch((e) => setError(getErrorMessage(e, "Could not load users.")))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  const peoplePage = usePaged(rows);
  const deptPage = usePaged(departments);

  return (
    <MainLayout title="Users" subtitle="Organization admin manages people and departments inside this office">
      <StatGrid
        items={[
          { label: "People", value: rows.length, icon: Users },
          { label: "Department heads", value: rows.filter((row) => row.role === "department_head").length, icon: Building2 },
          { label: "Auditors", value: rows.filter((row) => row.role === "auditor").length, icon: Shield },
          { label: "Departments", value: departments.length, icon: UserRound },
        ]}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: "people", label: "People" },
            { id: "departments", label: "Departments" },
          ]}
          value={tab}
          onChange={(id) => {
            setTab(id);
            peoplePage.setPage(1);
            deptPage.setPage(1);
          }}
        />
        <button
          type="button"
          onClick={() => (tab === "people" ? setPersonOpen(true) : setDeptOpen(true))}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#36A372] px-4 text-sm font-medium text-white"
        >
          <Plus size={16} /> {tab === "people" ? "Add person" : "Add department"}
        </button>
      </div>

      {error ? <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        {tab === "people" ? (
          <>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Department</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">Loading…</td></tr>
                ) : peoplePage.slice.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">No people yet.</td></tr>
                ) : (
                  peoplePage.slice.map((person) => (
                    <tr key={person.id} className="border-t border-gray-100">
                      <td className="px-4 py-3 font-medium text-gray-900">{person.full_name}</td>
                      <td className="px-4 py-3 text-gray-600">{person.email}</td>
                      <td className="px-4 py-3">{ROLE[person.role] || person.role}</td>
                      <td className="px-4 py-3 text-gray-600">
                        {departments.find((dept) => dept.id === person.department_id)?.name || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <Pager {...peoplePage} onPage={peoplePage.setPage} />
          </>
        ) : (
          <>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">What it handles</th>
                </tr>
              </thead>
              <tbody>
                {deptPage.slice.length === 0 ? (
                  <tr><td colSpan={2} className="px-4 py-8 text-center text-gray-500">No departments yet.</td></tr>
                ) : (
                  deptPage.slice.map((dept) => (
                    <tr key={dept.id} className="border-t border-gray-100">
                      <td className="px-4 py-3 font-medium text-gray-900">{dept.name}</td>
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

      <Modal title="Add a person" open={personOpen} onClose={() => setPersonOpen(false)}>
        <PersonForm
          departments={departments}
          onDone={() => {
            setPersonOpen(false);
            load();
          }}
        />
      </Modal>
      <Modal title="Add a department" open={deptOpen} onClose={() => setDeptOpen(false)}>
        <DepartmentForm
          onDone={() => {
            setDeptOpen(false);
            load();
          }}
        />
      </Modal>
    </MainLayout>
  );
}

function PersonForm({ departments, onDone }: { departments: Department[]; onDone: () => void }) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"auditor" | "officer" | "department_head" | "org_head" | "registrar">("registrar");
  const [departmentId, setDepartmentId] = useState<number | "">("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const needsDepartment = role === "department_head" || role === "officer";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await officeApi.createStaff({
        full_name: fullName,
        email,
        password,
        role,
        department_id: needsDepartment ? Number(departmentId) : null,
      });
      onDone();
    } catch (err) {
      setError(getErrorMessage(err, "Could not add this person."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label className="block text-sm font-medium">Full name<input value={fullName} onChange={(e) => setFullName(e.target.value)} required className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal" /></label>
      <label className="mt-3 block text-sm font-medium">Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal" /></label>
      <label className="mt-3 block text-sm font-medium">Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal" /></label>
      <label className="mt-3 block text-sm font-medium">
        Role
        <select value={role} onChange={(e) => setRole(e.target.value as typeof role)} className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal">
          <option value="registrar">Registrar</option>
          <option value="org_head">Head of organization</option>
          <option value="department_head">Head of department</option>
          <option value="officer">Staff member</option>
          <option value="auditor">Auditor</option>
        </select>
      </label>
      {needsDepartment ? (
        <label className="mt-3 block text-sm font-medium">
          Department
          <select value={departmentId} onChange={(e) => setDepartmentId(Number(e.target.value))} required className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal">
            <option value="">Select…</option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>{dept.name}</option>
            ))}
          </select>
        </label>
      ) : null}
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
      <button disabled={saving} className="mt-4 min-h-11 w-full rounded-lg bg-[#36A372] text-sm font-medium text-white disabled:opacity-50">
        {saving ? "Saving…" : "Add person"}
      </button>
    </form>
  );
}

function DepartmentForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await officeApi.createDepartment({ name, description });
      onDone();
    } catch (err) {
      setError(getErrorMessage(err, "Could not add this department."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label className="block text-sm font-medium">Name<input value={name} onChange={(e) => setName(e.target.value)} required className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal" /></label>
      <label className="mt-3 block text-sm font-medium">What this office handles<input value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal" /></label>
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
      <button disabled={saving} className="mt-4 min-h-11 w-full rounded-lg bg-[#36A372] text-sm font-medium text-white disabled:opacity-50">
        {saving ? "Saving…" : "Add department"}
      </button>
    </form>
  );
}
