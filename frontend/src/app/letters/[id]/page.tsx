"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Brain,
  FileText,
  Send,
  UserRoundCheck,
  CircleCheck,
} from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { AppIcon } from "@/components/ui/AppIcon";
import { letterApi } from "@/lib/api";
import ReroutePanel from "@/components/letters/ReroutePanel";
import StatusActions from "@/components/letters/StatusActions";
import ResponsePanel from "@/components/letters/ResponsePanel";
import LetterTimeline from "@/components/letters/LetterTimeline";
import LetterJourney from "@/components/letters/LetterJourney";
import { ConfidentialBadge } from "@/components/letters/ConfidentialMark";
import { Letter } from "@/types/letter";
import { formatDate } from "@/lib/utils";

export default function LetterDetailPage() {
  const params = useParams();
  const id = Number(params.id);
  const [letter, setLetter] = useState<Letter | null>(null);
  const [loading, setLoading] = useState(true);
  const [reviewing, setReviewing] = useState(false);
  const [finalDept, setFinalDept] = useState("");
  const [finalRecipient, setFinalRecipient] = useState("");
  const [notes, setNotes] = useState("");
  const [checkedBy, setCheckedBy] = useState("");
  const [error, setError] = useState("");
  const [receiptError, setReceiptError] = useState("");
  const [viewer, setViewer] = useState<{ role?: string; institution_id?: number } | null>(null);

  useEffect(() => {
    try {
      setViewer(JSON.parse(localStorage.getItem("intellipost.user") || "null"));
    } catch {
      setViewer(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!id || Number.isNaN(id)) {
        if (!cancelled) {
          setError("Invalid letter ID.");
          setLoading(false);
        }
        return;
      }
      try {
        const res = await letterApi.get(id);
        if (cancelled) return;
        setLetter(res.data);
        setFinalDept(res.data.suggested_department || "");
        setFinalRecipient(res.data.assigned_officer_id ? "" : "");
      } catch {
        if (!cancelled) setError("Could not load letter.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleHumanReview = async () => {
    if (!letter) return;
    setReviewing(true);
    setError("");
    try {
      const res = await letterApi.review(id, {
        final_department: finalDept,
        final_recipient: finalRecipient,
        human_notes: notes,
        human_checked_by: checkedBy || "Registrar",
      });
      setLetter(res.data);
    } catch {
      setError("Could not submit review. Try again.");
    } finally {
      setReviewing(false);
    }
  };

  const handleAutoRoute = async () => {
    if (!letter) return;
    setReviewing(true);
    setError("");
    try {
      const res = await letterApi.autoRoute(id);
      setLetter(res.data);
    } catch {
      setError("Could not auto-route. Confirm the letter has a suggested department.");
    } finally {
      setReviewing(false);
    }
  };

  if (loading) {
    return (
      <MainLayout title="Letter Details">
        <div className="py-20 text-center text-gray-500">Loading...</div>
      </MainLayout>
    );
  }

  if (!letter) {
    return (
      <MainLayout title="Letter Details">
        <div className="py-20 text-center text-gray-500">
          {error || "Letter not found"}
        </div>
      </MainLayout>
    );
  }

  const confidencePct =
    letter.ai_confidence_score != null
      ? `${Math.round(letter.ai_confidence_score * 100)}%`
      : letter.confidence_score
        ? `${(parseFloat(letter.confidence_score) * 100).toFixed(0)}%`
        : "—";

  const canManage =
    viewer?.role === "super_admin" ||
    viewer?.institution_id === letter.institution_id;

  return (
    <MainLayout title="Letter Details" subtitle={letter.reference_number}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/letters"
          className="inline-flex items-center gap-2 text-sm text-gray-600"
        >
          <AppIcon icon={ArrowLeft} size={16} /> Back to Letters
        </Link>
        <button
          type="button"
          onClick={async () => {
            setReceiptError("");
            try {
              const res = await letterApi.receipt(letter.id);
              const url = URL.createObjectURL(res.data);
              const link = document.createElement("a");
              link.href = url;
              link.download = `${letter.reference_number}-receipt.pdf`;
              link.click();
              URL.revokeObjectURL(url);
            } catch {
              setReceiptError("Could not download the counter receipt.");
            }
          }}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-800"
        >
          <AppIcon icon={FileText} size={16} />
          Counter receipt
        </button>
      </div>
      {receiptError ? <p className="mb-4 text-sm text-red-700">{receiptError}</p> : null}

      {error ? (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <div className="mb-6">
        <LetterJourney
          letterId={letter.id}
          onChanged={() => {
            letterApi.get(letter.id).then((r) => setLetter(r.data)).catch(console.error);
          }}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className={`space-y-6 ${canManage ? "lg:col-span-2" : "lg:col-span-3"}`}>
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="mb-5 flex items-center gap-2">
              <AppIcon icon={Brain} size={20} />
              <h3 className="font-semibold text-gray-900">AI Analysis Results</h3>
              {letter.is_confidential ? <ConfidentialBadge /> : null}
            </div>
            {letter.is_confidential ? (
              <p className="mb-4 rounded-lg bg-[#F0EBE9] px-3 py-2 text-sm text-[#1C1917]">
                {letter.body_hidden
                  ? "You can see the cover only. The text, sender, and file stay hidden. The registry, the head of the receiving organization, the department it is routed to, and anyone on the approval path can open the letter."
                  : "You can read this confidential letter. Other people in the office see only the cover: reference, status, and where it sits."}
              </p>
            ) : null}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <InfoRow label="Reference" value={letter.reference_number} />
              <InfoRow label="Confidence" value={confidencePct} />
              <InfoRow
                label="Sender"
                value={letter.sender_name || letter.sender || "—"}
              />
              <InfoRow label="Subject" value={letter.subject || "—"} />
              <InfoRow
                label="Suggested Department"
                value={letter.suggested_department || "—"}
              />
              <InfoRow
                label="Assigned Officer"
                value={
                  letter.assigned_officer_id
                    ? `#${letter.assigned_officer_id}`
                    : "—"
                }
              />
              <InfoRow label="Urgency" value={letter.urgency} />
              <InfoRow
                label="Status"
                value={letter.status.replace("_", " ")}
              />
              <InfoRow label="From organization" value={letter.source_institution || "—"} />
              <InfoRow label="Receiving organization" value={letter.receiving_institution || "—"} />
              <InfoRow
                label="Language"
                value={letter.original_language || "—"}
              />
              <InfoRow
                label="SLA deadline"
                value={letter.sla_deadline ? formatDate(letter.sla_deadline) : "—"}
              />
            </div>
            {letter.summary && !letter.body_hidden ? (
              <p className="mt-4 text-sm text-gray-800">{letter.summary}</p>
            ) : null}
            {letter.ai_confidence_score != null && !letter.suggested_department_id ? (
              <p className="mt-4 rounded-lg bg-[#F0EBE9] px-3 py-2 text-sm font-medium text-[#1C1917]">
                No department on this list matches the document. Choose one yourself, or return it.
              </p>
            ) : letter.requires_human_check ||
            (letter.ai_confidence_score != null &&
              letter.ai_confidence_score < 0.8) ? (
              <p className="mt-4 rounded-lg bg-[#F0EBE9] px-3 py-2 text-sm font-medium text-[#1C1917]">
                Human review required. AI suggests; a registrar confirms.
              </p>
            ) : null}
            {!letter.body_hidden && (letter.routing_reason_sw || letter.routing_reason_en) ? (
              <div className="mt-4 rounded-lg border border-gray-200 bg-[#F0EBE9] p-3 text-sm text-gray-800">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                  Sababu za usambazaji
                </p>
                <p className="mt-1">
                  {letter.routing_reason_sw || letter.routing_reason_en}
                </p>
                {letter.routing_reason_en && letter.routing_reason_sw ? (
                  <p className="mt-2 text-gray-600">{letter.routing_reason_en}</p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="mb-4 flex items-center gap-2">
              <AppIcon icon={FileText} size={20} />
              <h3 className="font-semibold text-gray-900">
                Extracted Text (OCR)
              </h3>
            </div>
            {letter.body_hidden ? (
              <p className="rounded-lg bg-[#F0EBE9] px-4 py-6 text-sm text-[#1C1917]">
                The extracted text is hidden for this account.
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg bg-gray-50 p-4 text-sm text-gray-700">
                {letter.extracted_text || "No text extracted."}
              </div>
            )}
          </div>

          {canManage && !letter.body_hidden ? <ResponsePanel letterId={letter.id} /> : null}

          <LetterTimeline letterId={letter.id} />
        </div>

        {canManage ? <div className="space-y-6">
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <h3 className="mb-4 font-semibold text-gray-900">
              Routing Actions
            </h3>
            {["routed", "in_review", "actioned", "closed"].includes(letter.status) ? (
              <div className="py-4 text-center">
                <AppIcon icon={CircleCheck} size={28} className="mx-auto" />
                <p className="mt-3 font-medium text-gray-900">Letter Routed</p>
                <p className="mt-1 text-sm text-gray-500">
                  To: {letter.confirmed_department || "—"}
                </p>
                {letter.routed_at && (
                  <p className="mt-2 text-xs text-gray-400">
                    {formatDate(letter.routed_at)}
                  </p>
                )}
              </div>
            ) : (
              <>
                <button
                  onClick={handleAutoRoute}
                  disabled={reviewing || !letter.suggested_department_id}
                  className="mb-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#36A372] py-2.5 font-medium text-white disabled:opacity-50"
                >
                  <AppIcon icon={Send} size={16} className="text-white" />
                  Accept AI Suggestion & Route
                </button>
                <p className="my-4 text-center text-xs text-gray-500">
                  OR Human Review
                </p>
                <div className="space-y-3">
                  <input
                    value={finalDept}
                    onChange={(e) => setFinalDept(e.target.value)}
                    placeholder="Final department"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                  <input
                    value={finalRecipient}
                    onChange={(e) => setFinalRecipient(e.target.value)}
                    placeholder="Final recipient"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                  <input
                    value={checkedBy}
                    onChange={(e) => setCheckedBy(e.target.value)}
                    placeholder="Reviewed by"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Notes"
                    rows={3}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                  <button
                    onClick={handleHumanReview}
                    disabled={reviewing}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#36A372] py-2.5 font-medium text-[#36A372] disabled:opacity-50"
                  >
                    <AppIcon icon={UserRoundCheck} size={16} />
                    Confirm & Route
                  </button>
                </div>
              </>
            )}
          </div>

          <StatusActions letter={letter} onUpdated={setLetter} />
        </div> : null}
      </div>

      {canManage && ["routed", "in_review", "actioned", "pending_review"].includes(letter.status) && (
        <div className="mt-6">
          <ReroutePanel
            letterId={letter.id}
            currentDepartmentId={letter.confirmed_department_id}
            onDone={() => {
              letterApi.get(Number(letter.id)).then((r) => setLetter(r.data)).catch(console.error);
            }}
          />
        </div>
      )}
    </MainLayout>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <p className="mt-0.5 text-sm font-medium capitalize text-gray-900">
        {value}
      </p>
    </div>
  );
}
