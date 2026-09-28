"use client";

import { useEffect, useState } from "react";
import MainLayout from "@/components/layout/MainLayout";
import { api } from "@/lib/api";
import { Plus, Trash2 } from "lucide-react";
import { AppIcon } from "@/components/ui/AppIcon";

type User = {
  id: number;
  full_name: string;
  email: string;
  role: string;
  department_id: number | null;
};

type Department = { id: number; name: string };

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [depts, setDepts] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);

  async function load() {
    try {
      const [u, d] = await Promise.all([
        api.get<User[]>("/admin/users"),
        api.get<Department[]>("/admin/departments"),
      ]);
      setUsers(u.data);
      setDepts(d.data);
    } catch {
      setError("Could not load users. Confirm you are Super Admin.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleDelete(id: number) {
    if (!confirm("Delete this user?")) return;
    try {
      await api.delete(`/admin/users/${id}`);
      load();
    } catch {
      setError("Could not delete user.");
    }
  }

  return (
    <MainLayout title="User management" subtitle="Super Admin only">
      <div className="space-y-4">
        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end">
          <button
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#36A372] px-4 py-2 text-sm font-medium text-white"
          >
            <AppIcon icon={Plus} size={16} />
            New user
          </button>
        </div>

        {showForm ? (
          <NewUserForm
            departments={depts}
            onDone={() => {
              setShowForm(false);
              load();
            }}
          />
        ) : null}

        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-2 text-left">Name</th>
                <th className="px-4 py-2 text-left">Email</th>
                <th className="px-4 py-2 text-left">Role</th>
                <th className="px-4 py-2 text-left">Dept</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                    Loading…
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                    No users.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="border-t border-gray-100">
                    <td className="px-4 py-2">{u.full_name}</td>
                    <td className="px-4 py-2 text-gray-500">{u.email}</td>
                    <td className="px-4 py-2 capitalize">
                      {u.role.replace("_", " ")}
                    </td>
                    <td className="px-4 py-2 text-gray-500">
                      {depts.find((d) => d.id === u.department_id)?.name || "—"}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <button
                        onClick={() => handleDelete(u.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-red-500 hover:bg-red-50"
                        aria-label="Delete"
                      >
                        <AppIcon icon={Trash2} size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </MainLayout>
  );
}

function NewUserForm({
  departments,
  onDone,
}: {
  departments: Department[];
  onDone: () => void;
}) {
  const [full_name, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("registrar");
  const [department_id, setDeptId] = useState<number | "">("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await api.post("/admin/users", {
        full_name,
        email,
        password,
        role,
        department_id: department_id || null,
      });
      onDone();
    } catch {
      setError("Could not create user.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-3 rounded-xl border border-gray-200 bg-white p-5"
    >
      <input
        placeholder="Full name"
        value={full_name}
        onChange={(e) => setFullName(e.target.value)}
        className="h-10 w-full rounded-lg border border-gray-300 px-3 text-sm"
        required
      />
      <input
        type="email"
        placeholder="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="h-10 w-full rounded-lg border border-gray-300 px-3 text-sm"
        required
      />
      <input
        type="password"
        placeholder="Password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="h-10 w-full rounded-lg border border-gray-300 px-3 text-sm"
        required
      />
      <select
        value={role}
        onChange={(e) => setRole(e.target.value)}
        className="h-10 w-full rounded-lg border border-gray-300 px-3 text-sm"
      >
        <option value="registrar">Registrar</option>
        <option value="officer">Officer</option>
        <option value="auditor">Auditor</option>
        <option value="super_admin">Super Admin</option>
      </select>
      <select
        value={department_id}
        onChange={(e) => setDeptId(Number(e.target.value))}
        className="h-10 w-full rounded-lg border border-gray-300 px-3 text-sm"
      >
        <option value="">No department</option>
        {departments.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <button
        type="submit"
        disabled={loading}
        className="h-10 w-full rounded-lg bg-[#36A372] text-sm font-medium text-white disabled:opacity-50"
      >
        {loading ? "Creating…" : "Create"}
      </button>
    </form>
  );
}
