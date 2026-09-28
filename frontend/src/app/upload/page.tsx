"use client";

import { useEffect, useState } from "react";
import { FileUp } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { AppIcon } from "@/components/ui/AppIcon";
import { letterApi, orgApi } from "@/lib/api";
import { Letter } from "@/types/letter";
import { getErrorMessage } from "@/types/api";

export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [letter, setLetter] = useState<Letter | null>(null);
  const [text, setText] = useState("");
  const [depts, setDepts] = useState<{ id: number; name: string }[]>([]);
  const [deptId, setDeptId] = useState<number | "">("");
  const [confidential, setConfidential] = useState(false);
  const [loading, setLoading] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    orgApi
      .departments()
      .then((r) => setDepts(r.data))
      .catch(() => {});
  }, []);

  async function doUpload() {
    if (!file) return setError("Choose a PDF or image first.");
    setLoading("ocr");
    setError("");
    const fd = new FormData();
    fd.append("file", file);
    fd.append("confidential", confidential ? "true" : "false");
    try {
      const { data } = await letterApi.upload(fd);
      setLetter(data);
      setText(data.extracted_text || "");
    } catch (e: unknown) {
      setError(
        getErrorMessage(
          e,
          "Upload failed — sign in again if the token expired."
        )
      );
    } finally {
      setLoading("");
    }
  }

  async function doClassify() {
    if (!letter) return;
    setLoading("ai");
    try {
      const { data } = await letterApi.classify(letter.id, text);
      setLetter(data);
      setDeptId(data.suggested_department_id || "");
    } catch (e: unknown) {
      setError(getErrorMessage(e, "Classification failed"));
    } finally {
      setLoading("");
    }
  }

  async function doRoute() {
    if (!letter || !deptId) return setError("Select a department.");
    setLoading("route");
    try {
      const { data } = await letterApi.route(letter.id, Number(deptId));
      setLetter(data);
    } catch (e: unknown) {
      setError(getErrorMessage(e, "Routing failed"));
    } finally {
      setLoading("");
    }
  }

  return (
    <MainLayout
      title="Upload letter"
      subtitle="UC-1: OCR → confirm text → classify → route"
    >
      <div className="mx-auto max-w-3xl space-y-5">
        <section className="rounded-xl border bg-white p-6">
          <label className="flex cursor-pointer flex-col items-center rounded-lg border border-dashed px-4 py-8">
            <AppIcon icon={FileUp} size={28} />
            <p className="mt-3 text-sm font-medium">
              {file ? file.name : "PDF, JPG or PNG"}
            </p>
            <input
              type="file"
              className="hidden"
              accept=".pdf,.jpg,.jpeg,.png,.tiff,.tif,.bmp"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
          <label className="mt-4 flex items-start gap-3 rounded-lg border border-gray-200 bg-[#F0EBE9] px-3 py-3 text-sm">
            <input
              type="checkbox"
              checked={confidential}
              onChange={(e) => setConfidential(e.target.checked)}
              className="mt-1"
            />
            <span>
              <span className="font-medium text-gray-900">Confidential</span>
              <span className="mt-1 block text-xs font-normal text-gray-600">
                You can still read it after upload. Other people see only the cover unless they head this organization, work in the department it is routed to, or sit on the approval path.
              </span>
            </span>
          </label>
          <button
            onClick={doUpload}
            disabled={!!loading}
            className="mt-4 min-h-11 w-full rounded-lg bg-[#36A372] font-medium text-white"
          >
            {loading === "ocr" ? "Extracting text…" : "1. Upload & extract (OCR)"}
          </button>
        </section>

        {letter && (
          <section className="rounded-xl border bg-white p-6">
            <p className="ref-id text-sm text-[#36A372]">
              {letter.reference_number}
            </p>
            <h3 className="font-display mt-2">2. Confirm extracted text</h3>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={8}
              className="mt-3 w-full rounded-lg border p-3 text-sm"
            />
            <button
              onClick={doClassify}
              disabled={!!loading}
              className="mt-4 min-h-11 w-full rounded-lg border border-[#36A372] font-medium text-[#36A372]"
            >
              {loading === "ai" ? "Classifying…" : "3. Run AI classification"}
            </button>
          </section>
        )}

        {letter?.ai_confidence_score != null && (
          <section className="rounded-xl border bg-white p-6">
            <h3 className="font-display">4. Confirm routing</h3>
            <p className="mt-2 text-sm text-gray-600">
              Subject: {letter.subject} · Sender: {letter.sender_name} · Urgency:{" "}
              {letter.urgency} · Language: {letter.original_language || "—"} ·
              Confidence: {Math.round((letter.ai_confidence_score || 0) * 100)}%
            </p>
            {letter.summary ? (
              <p className="mt-3 text-sm text-gray-800">{letter.summary}</p>
            ) : null}
            {!letter.suggested_department_id ? (
              <p className="mt-3 rounded-lg bg-[#F0EBE9] px-3 py-2 text-sm font-medium text-[#1C1917]">
                No department on this list matches the document. The suggestion was left empty. Choose a department yourself, or do not route it.
              </p>
            ) : (
              <p className="mt-3 rounded-lg bg-[#E8F6EF] px-3 py-2 text-sm font-medium text-[#206244]">
                Suggested from the document: {letter.suggested_department}. A person still confirms before it is routed.
              </p>
            )}
            <div className="mt-3 rounded-lg border border-gray-200 bg-[#F0EBE9] p-3 text-sm text-gray-800">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                Sababu za usambazaji
              </p>
              <p className="mt-1">
                {letter.routing_reason_sw ||
                  letter.routing_reason_en ||
                  "No routing reason returned."}
              </p>
              {letter.routing_reason_en && letter.routing_reason_sw ? (
                <p className="mt-2 text-gray-600">{letter.routing_reason_en}</p>
              ) : null}
            </div>
            <label className="mt-4 block text-sm font-medium">
              Department
              <select
                value={deptId}
                onChange={(e) => setDeptId(Number(e.target.value))}
                className="mt-1 min-h-11 w-full rounded-lg border px-3 text-sm"
              >
                <option value="">Select…</option>
                {depts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                    {d.id === letter.suggested_department_id
                      ? " (AI suggestion)"
                      : ""}
                  </option>
                ))}
              </select>
            </label>
            {letter.status === "routed" ? (
              <p className="mt-4 text-sm font-medium">
                Status: routed · {letter.confirmed_department}
                {letter.sla_deadline
                  ? ` · SLA ${new Date(letter.sla_deadline).toLocaleString("en-GB", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}`
                  : ""}
              </p>
            ) : (
              <button
                onClick={doRoute}
                disabled={!!loading}
                className="mt-4 min-h-11 w-full rounded-lg bg-[#36A372] font-medium text-white"
              >
                {loading === "route"
                  ? "Routing…"
                  : "Accept / override and route"}
              </button>
            )}
          </section>
        )}
        {error ? <p className="text-sm">{error}</p> : null}
      </div>
    </MainLayout>
  );
}
