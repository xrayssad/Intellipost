"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Brain,
  FileText,
  Send,
} from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { AppIcon } from "@/components/ui/AppIcon";
import { letterApi, orgApi } from "@/lib/api";
import { getErrorMessage } from "@/types/api";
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
  const [error, setError] = useState("");
  const [receiptError, setReceiptError] = useState("");
  const [viewer, setViewer] = useState<{ role?: string; institution_id?: number } | null>(null);
  const [depts, setDepts] = useState<{ id: number; name: string }[]>([]);
  const [routeDept, setRouteDept] = useState<number | "">("");

  useEffect(() => {
    try {
      setViewer(JSON.parse(localStorage.getItem("intellipost.user") || "null"));
    } catch {
      setViewer(null);
    }
  }, []);

  useEffect(() => {
    if (!viewer?.role || !["registrar", "org_admin", "org_head"].includes(viewer.role)) return;
    orgApi
      .departments()
      .then((res) => setDepts(res.data || []))
      .catch(() => setDepts([]));
  }, [viewer?.role]);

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
        setRouteDept(res.data.suggested_department_id || "");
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

  useEffect(() => {
    if (!letter || letter.body_hidden) return;
    if (letter.status !== "pending_review") return;
    if (letter.classification_engine && letter.classification_engine !== "running") return;
    let cancelled = false;
    const started = Date.now();
    const timer = setInterval(async () => {
      if (Date.now() - started > 120000) {
        clearInterval(timer);
        return;
      }
      try {
        const res = await letterApi.get(id);
        if (cancelled) return;
        setLetter(res.data);
        if (res.data.classification_engine) {
          if (res.data.suggested_department_id) setRouteDept(res.data.suggested_department_id);
          clearInterval(timer);
        }
      } catch {
        /* keep waiting for the suggestion */
      }
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [id, letter?.id, letter?.body_hidden, letter?.classification_engine, letter?.status]);

  const handleRoute = async (departmentId: number) => {
    if (!letter) return;
    setReviewing(true);
    setError("");
    try {
      const res = await letterApi.route(id, departmentId);
      setLetter(res.data);
    } catch (e) {
      setError(getErrorMessage(e, "Could not route this letter. Choose a department in this organization."));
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
        ? `${(parseFloat(String(letter.confidence_score)) * 100).toFixed(0)}%`
        : "—";

  const role = viewer?.role;
  const receiving = viewer?.institution_id === letter.institution_id;
  const showRouting = receiving && ["registrar", "org_admin", "org_head"].includes(role || "");
  const showStatus = receiving && ["registrar", "org_head", "officer", "department_head"].includes(role || "");
  const showStatusPanel = showStatus && letter.status !== "pending_review";
  const showReroute = receiving && ["registrar", "org_head", "org_admin"].includes(role || "");
  const showResponse = receiving && !!role && role !== "auditor" && !letter.body_hidden;
  const showSide = showRouting || showStatusPanel;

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

      <p className="mb-6 rounded-xl border border-[#36A372]/30 bg-[#E8F6EF] px-4 py-3 text-sm text-[#1C1917]">
        {nextFor(letter, role, receiving)}
      </p>

      {receiving && !letter.body_hidden ? (
        <ClassificationPanel letter={letter} departments={depts} />
      ) : null}

      {showRouting && !["routed", "in_review", "actioned", "closed"].includes(letter.status) ? (
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5">
          <h3 className="font-semibold text-gray-900">Confirm the department</h3>
          <p className="mt-1 text-sm text-gray-600">
            The suggestion above comes from the extracted text. The organization admin or the registry still chooses the department. That choice sets the reply time and puts the letter on that desk.
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block flex-1 text-sm">
              Department
              <select
                value={routeDept}
                onChange={(e) => setRouteDept(e.target.value ? Number(e.target.value) : "")}
                className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm"
              >
                <option value="">Select…</option>
                {depts.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                    {dept.id === letter.suggested_department_id ? " (suggested)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => routeDept && handleRoute(Number(routeDept))}
              disabled={reviewing || !routeDept}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#36A372] px-4 font-medium text-white disabled:opacity-50"
            >
              <AppIcon icon={Send} size={16} className="text-white" />
              {reviewing ? "Sending…" : "Send to this department"}
            </button>
          </div>
        </div>
      ) : null}

      <div className="mb-6">
        <LetterDocument
          letterId={letter.id}
          filename={letter.original_filename}
          hidden={!!letter.body_hidden}
          extractedText={letter.extracted_text}
        />
      </div>

      <div className="mb-6">
        <LetterJourney
          letterId={letter.id}
          onChanged={() => {
            letterApi.get(letter.id).then((r) => setLetter(r.data)).catch(console.error);
          }}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className={`space-y-6 ${showSide ? "lg:col-span-2" : "lg:col-span-3"}`}>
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
          </div>

          {showResponse ? <ResponsePanel letterId={letter.id} /> : null}

          <LetterTimeline letterId={letter.id} />
        </div>

        {showStatusPanel ? (
          <div className="space-y-6">
            <StatusActions letter={letter} onUpdated={setLetter} />
          </div>
        ) : null}
      </div>

      {showReroute && !!letter.confirmed_department_id && ["routed", "in_review", "actioned"].includes(letter.status) && (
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

function ClassificationPanel({
  letter,
  departments,
}: {
  letter: Letter;
  departments: { id: number; name: string }[];
}) {
  const waiting =
    letter.status === "pending_review" &&
    (!letter.classification_engine || letter.classification_engine === "running");
  const skipped = !letter.classification_engine && letter.status !== "pending_review";
  const evidence = letter.classification_evidence || [];
  const confidence =
    letter.ai_confidence_score != null ? `${Math.round(letter.ai_confidence_score * 100)}%` : "—";

  return (
    <section className="mb-6 rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex items-center gap-2">
        <AppIcon icon={Brain} size={20} />
        <h3 className="font-semibold text-gray-900">How this letter was classified</h3>
      </div>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-gray-700">
        <li>The file is read and its text is extracted.</li>
        <li>That text is read for the action the sender is asking the office to take.</li>
        <li>The action is compared with this organization&apos;s departments.</li>
        <li>A department is suggested from phrases in the extracted text. A person still confirms it.</li>
      </ol>

      {waiting ? (
        <p className="mt-4 rounded-lg bg-[#F0EBE9] px-3 py-2 text-sm text-[#1C1917]">
          Text is extracted. The department suggestion is still being prepared from that text.
        </p>
      ) : null}

      {skipped ? (
        <p className="mt-4 text-sm text-gray-600">
          This letter was placed with a department directly, so no suggestion was prepared from the extracted text.
        </p>
      ) : null}

      {letter.classification_engine && letter.classification_engine !== "running" ? (
        <div className="mt-4 space-y-4">
          <p className="text-sm text-gray-800">{engineExplanation(letter.classification_engine)}</p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InfoRow
              label="Request found in the text"
              value={letter.classification_purpose || letter.summary || "—"}
              plain
            />
            <InfoRow label="Subject" value={letter.subject || "—"} />
            <InfoRow
              label="Suggested department"
              value={letter.suggested_department || "No department matched"}
            />
            <InfoRow label="Confidence" value={confidence} />
          </div>

          {departments.length ? (
            <p className="text-sm text-gray-700">
              Departments compared: {departments.map((dept) => dept.name).join(", ")}.
            </p>
          ) : null}

          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
              Taken from the extracted text
            </p>
            {evidence.length ? (
              <ul className="mt-2 space-y-2">
                {evidence.map((phrase) => (
                  <li key={phrase} className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-800">
                    “{phrase}”
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-gray-600">
                No exact phrase from the letter was kept with this suggestion.
              </p>
            )}
          </div>

          {letter.suggested_department ? (
            <p className="text-sm text-gray-800">
              Those details point to <span className="font-semibold">{letter.suggested_department}</span>
              {letter.alternative_department
                ? `. The next possibility was ${letter.alternative_department}, and it fits the extracted text less closely.`
                : "."}
            </p>
          ) : (
            <p className="rounded-lg bg-[#F0EBE9] px-3 py-2 text-sm text-[#1C1917]">
              No department on this list matches the extracted text. Choose one yourself.
            </p>
          )}

          {letter.routing_reason_sw || letter.routing_reason_en ? (
            <div className="rounded-lg border border-gray-200 bg-[#F0EBE9] p-3 text-sm text-gray-800">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                Why this department
              </p>
              <p className="mt-1">{letter.routing_reason_sw || letter.routing_reason_en}</p>
              {letter.routing_reason_en && letter.routing_reason_sw ? (
                <p className="mt-2 text-gray-600">{letter.routing_reason_en}</p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function engineExplanation(engine: string) {
  if (engine === "openrouter") {
    return "A language model read the extracted text, named the action being requested, and matched that action to one department in this organization.";
  }
  if (engine === "rules") {
    return "The language model was unavailable. The suggestion comes from words in the extracted text that match a department in this organization.";
  }
  if (engine === "failed") {
    return "Classification did not finish. The extracted text is still available. Choose the department yourself.";
  }
  return "The extracted text was not enough to match a department. Choose one yourself.";
}

function nextFor(letter: Letter, role: string | undefined, receiving: boolean) {
  if (letter.body_hidden) {
    return "You can see the cover only. The registry, the head, and the department it is routed to can open the letter itself.";
  }
  if (!receiving) {
    return "You sent this letter. The receiving office can open the original file and the extracted text. Their registry confirms the department.";
  }
  if (letter.status === "pending_review") {
    if (role === "org_admin" || role === "org_head" || role === "registrar") {
      if (!letter.classification_engine || letter.classification_engine === "running") {
        return "The letter text is extracted. A department suggestion is being prepared from that text. You confirm the department after the suggestion appears.";
      }
      return letter.suggested_department
        ? `Classification read the extracted text and suggests ${letter.suggested_department}. Confirm that department, or choose another. That sets the reply time.`
        : "Classification read the extracted text and did not match a department. Choose one below, then send the letter. That sets the reply time.";
    }
    return "The registry confirms the department next.";
  }
  if (letter.status === "routed" || letter.status === "in_review") {
    if (role === "officer" || role === "department_head") {
      return "This letter is on your desk. Read it and record a response. If your name is on the approval path, decide it above.";
    }
    if (role === "org_head") {
      return "The department has the letter. Assign the approval path if it is not set. The named people then decide in order.";
    }
    return `The letter is with ${letter.confirmed_department || "the department"}. They read it and record the response.`;
  }
  if (letter.status === "actioned") return "The work is recorded. Close the letter when nothing else is required.";
  if (letter.status === "closed") return "This letter is closed.";
  return "The path above shows who acts next.";
}

function LetterDocument({
  letterId,
  filename,
  hidden,
  extractedText,
}: {
  letterId: number;
  filename?: string;
  hidden: boolean;
  extractedText?: string;
}) {
  const [pages, setPages] = useState<string[]>([]);
  const [failed, setFailed] = useState("");
  const [fileError, setFileError] = useState("");

  useEffect(() => {
    if (hidden) return;
    const urls: string[] = [];
    let cancelled = false;
    letterApi
      .preview(letterId)
      .then(async (res) => {
        if (cancelled) return;
        const count = res.data.pages || 0;
        const loaded: string[] = [];
        for (let page = 1; page <= count; page += 1) {
          const image = await letterApi.previewPage(letterId, page);
          if (cancelled) return;
          const url = URL.createObjectURL(image.data);
          urls.push(url);
          loaded.push(url);
        }
        if (!cancelled) setPages(loaded);
      })
      .catch(() => {
        if (!cancelled) setFailed("The original letter could not be opened.");
      });
    return () => {
      cancelled = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [letterId, hidden]);

  async function downloadOriginal() {
    setFileError("");
    try {
      const res = await letterApi.file(letterId);
      const url = URL.createObjectURL(res.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename || "letter";
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setFileError("Could not download the original file.");
    }
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <AppIcon icon={FileText} size={20} />
          <h3 className="font-semibold text-gray-900">Letter as it was sent</h3>
        </div>
        {hidden ? null : (
          <button
            type="button"
            onClick={downloadOriginal}
            className="inline-flex h-10 items-center rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-800"
          >
            Download original file
          </button>
        )}
      </div>
      {fileError ? <p className="mb-3 text-sm text-red-700">{fileError}</p> : null}
      {hidden ? (
        <p className="rounded-lg bg-[#F0EBE9] px-4 py-6 text-sm text-[#1C1917]">
          The letter file and the extracted text are hidden for this account.
        </p>
      ) : failed ? (
        <p className="rounded-lg bg-[#F0EBE9] px-4 py-6 text-sm text-[#1C1917]">{failed}</p>
      ) : pages.length === 0 ? (
        <p className="rounded-lg bg-gray-50 px-4 py-6 text-sm text-gray-500">Opening the letter pages…</p>
      ) : (
        <div className="max-h-[70vh] space-y-4 overflow-y-auto">
          {pages.map((url, index) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={url}
              src={url}
              alt={`${filename || "Letter"} page ${index + 1}`}
              className="w-full rounded-lg border border-gray-200"
            />
          ))}
        </div>
      )}
      {hidden ? null : (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm font-semibold text-gray-900">Extracted text</summary>
          <div className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg bg-gray-50 p-4 text-sm text-gray-700">
            {extractedText || "No text extracted."}
          </div>
        </details>
      )}
    </div>
  );
}

function InfoRow({ label, value, plain }: { label: string; value: string; plain?: boolean }) {
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`mt-0.5 text-sm font-medium text-gray-900 ${plain ? "" : "capitalize"}`}>
        {value}
      </p>
    </div>
  );
}
