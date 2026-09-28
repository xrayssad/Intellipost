"use client";

import { useEffect, useState } from "react";
import MainLayout from "@/components/layout/MainLayout";
import { adminApi } from "@/lib/api";

export default function AdminDepartmentsPage() {
  const [rows, setRows] = useState<{ id: number; name: string; description?: string }[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");

  function load() {
    adminApi
      .departments()
      .then((r) => setRows(r.data))
      .catch(() => setError("Could not load departments (admin only)."));
  }

  useEffect(() => {
    load();
  }, []);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await adminApi.createDepartment({ name, description });
      setName("");
      setDescription("");
      load();
    } catch (err: any) {
      setError(err.response?.data?.detail || "Create failed");
    }
  }

  return (
    <MainLayout title="Departments" subtitle="Institution structure">
      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={onCreate} className="rounded-xl border border-gray-200 bg-white p-5">
          <h3 className="font-display text-lg">Add department</h3>
          <label className="mt-4 block text-sm font-medium">
            Name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border px-3 text-sm"
              required
            />
          </label>
          <label className="mt-3 block text-sm font-medium">
            Description
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border px-3 text-sm"
            />
          </label>
          {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
          <button className="mt-4 min-h-11 rounded-lg bg-[#36A372] px-4 text-sm font-semibold text-white">
            Save
          </button>
        </form>
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <ul className="divide-y divide-gray-100">
            {rows.map((d) => (
              <li key={d.id} className="px-5 py-4">
                <p className="font-medium">{d.name}</p>
                <p className="text-sm text-gray-500">{d.description || "—"}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </MainLayout>
  );
}
