"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, FileUp, LoaderCircle, Send } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { AppIcon } from "@/components/ui/AppIcon";
import { letterApi, officeApi } from "@/lib/api";
import { getErrorMessage } from "@/types/api";

type Org = { id: number; name: string };
type Department = { id: number; name: string };

export default function SendPage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [scope, setScope] = useState<"internal" | "external">("internal");
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [targetId, setTargetId] = useState<number | "">("");
  const [departmentId, setDepartmentId] = useState<number | "">("");
  const [confidential, setConfidential] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [role, setRole] = useState("");

  useEffect(() => {
    try {
      const next = JSON.parse(localStorage.getItem("intellipost.user") || "null")?.role || "";
      setRole(next);
      if (next === "registrar") setScope("internal");
    } catch {
      setRole("");
    }
  }, []);

  useEffect(() => {
    officeApi.organizations().then((res) => setOrgs(res.data)).catch(() => setOrgs([]));
    officeApi.departments().then((res) => setDepartments(res.data)).catch(() => setDepartments([]));
  }, []);

  async function submit() {
    if (!file) {
      setError("Attach the letter file (PDF or scan).");
      return;
    }
    if (scope === "internal" && !departmentId) {
      setError("Choose the department inside your organization.");
      return;
    }
    if (scope === "external" && !targetId) {
      setError("Choose the organization that should receive this letter.");
      return;
    }
    setLoading(true);
    setError("");
    const formData = new FormData();
    formData.append("file", file);
    formData.append("scope", scope);
    if (scope === "external") formData.append("target_institution_id", String(targetId));
    if (scope === "internal") formData.append("department_id", String(departmentId));
    formData.append("confidential", confidential ? "true" : "false");
    try {
      await letterApi.sendToOrganization(formData);
      router.push("/sent");
    } catch (e: unknown) {
      setError(getErrorMessage(e, "Could not send the letter."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <MainLayout
      title="Send official letter"
      subtitle={
        role === "registrar"
          ? "Lodge it inside your organization."
          : "Lodge it inside your organization, or send it to another."
      }
    >
      <div className="mx-auto max-w-2xl rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className={`grid gap-3 ${role === "registrar" ? "" : "sm:grid-cols-2"}`}>
          <button
            type="button"
            onClick={() => setScope("internal")}
            className={`rounded-xl border px-4 py-4 text-left ${
              scope === "internal" ? "border-[#36A372] bg-[#E8F6EF]" : "border-gray-200"
            }`}
          >
            <AppIcon icon={Building2} size={18} />
            <p className="mt-2 text-sm font-medium text-gray-900">Within this organization</p>
            <p className="mt-1 text-xs text-gray-500">Goes to a department, then through the approval path.</p>
          </button>
          {role === "registrar" ? null : <button
            type="button"
            onClick={() => setScope("external")}
            className={`rounded-xl border px-4 py-4 text-left ${
              scope === "external" ? "border-[#36A372] bg-[#E8F6EF]" : "border-gray-200"
            }`}
          >
            <AppIcon icon={Send} size={18} />
            <p className="mt-2 text-sm font-medium text-gray-900">Another organization</p>
            <p className="mt-1 text-xs text-gray-500">They review it, route it, and run their own approvals.</p>
          </button>}
        </div>

        {scope === "internal" ? (
          <label className="mt-5 block text-sm font-medium">
            Department
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(Number(e.target.value))}
              className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal"
            >
              <option value="">Select…</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="mt-5 block text-sm font-medium">
            Receiving organization
            <select
              value={targetId}
              onChange={(e) => setTargetId(Number(e.target.value))}
              className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal"
            >
              <option value="">Select…</option>
              {orgs.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="mt-5 flex items-start gap-3 rounded-lg border border-gray-200 bg-[#F0EBE9] px-3 py-3 text-sm">
          <input
            type="checkbox"
            checked={confidential}
            onChange={(e) => setConfidential(e.target.checked)}
            className="mt-1"
          />
          <span>
            <span className="font-medium text-gray-900">Confidential</span>
            <span className="mt-1 block text-xs font-normal text-gray-600">
              The head of the receiving organization, the department it is routed to, and anyone on the approval path can read the letter. Everyone else sees the cover only: reference, status, and where it sits.
            </span>
          </span>
        </label>

        <label className="mt-5 flex cursor-pointer flex-col items-center rounded-lg border border-dashed border-gray-300 px-4 py-8 text-center">
          <AppIcon icon={FileUp} size={28} />
          <p className="mt-3 text-sm font-medium">{file ? file.name : "Attach PDF or scanned letter"}</p>
          <input
            type="file"
            className="hidden"
            accept=".pdf,.jpg,.jpeg,.png,.tiff,.bmp"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
        </label>

        {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}

        <button
          onClick={submit}
          disabled={loading}
          className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#36A372] font-medium text-white disabled:opacity-50"
        >
          {loading ? (
            <AppIcon icon={LoaderCircle} size={18} className="animate-spin text-white" />
          ) : (
            <AppIcon icon={Send} size={18} className="text-white" />
          )}
          Lodge letter
        </button>
      </div>
    </MainLayout>
  );
}
