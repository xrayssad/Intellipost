"use client";

import { useEffect, useRef, useState } from "react";
import { MessageSquare, Paperclip, Send, FileText } from "lucide-react";
import { AppIcon } from "@/components/ui/AppIcon";
import { letterApi } from "@/lib/api";
import { formatDate } from "@/lib/utils";

type LetterResponse = {
  id: number;
  response_text: string | null;
  attachment_name: string | null;
  attachment_path: string | null;
  responded_by: number | null;
  created_at: string;
};

export default function ResponsePanel({ letterId }: { letterId: number }) {
  const [responses, setResponses] = useState<LetterResponse[]>([]);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const { data } = await letterApi.responses(letterId);
        if (!cancelled) setResponses(data);
      } catch {
        if (!cancelled) setError("Could not load responses.");
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [letterId]);

  async function reload() {
    try {
      const { data } = await letterApi.responses(letterId);
      setResponses(data);
    } catch {
      setError("Could not load responses.");
    }
  }

  async function openAttachment(responseId: number, name: string) {
    setError("");
    try {
      const { data } = await letterApi.responseFile(letterId, responseId);
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Could not open the attachment.");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() && !file) {
      setError("Andika response au ambatisha file.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await letterApi.addResponse(letterId, {
        response_text: text.trim() || undefined,
        file: file || undefined,
      });
      setText("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      await reload();
    } catch {
      setError("Could not submit response.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6">
      <div className="mb-4 flex items-center gap-2">
        <AppIcon icon={MessageSquare} size={20} />
        <h3 className="font-semibold text-gray-900">
          Responses {responses.length > 0 ? `(${responses.length})` : ""}
        </h3>
      </div>

      {/* Existing responses */}
      {responses.length > 0 ? (
        <ul className="mb-5 space-y-3 border-l-2 border-[#E8F6EF] pl-4">
          {responses.map((r) => (
            <li key={r.id} className="text-sm">
              {r.response_text ? (
                <p className="whitespace-pre-wrap text-gray-800">{r.response_text}</p>
              ) : null}
              {r.attachment_name ? (
                <button
                  type="button"
                  onClick={() => openAttachment(r.id, r.attachment_name || "attachment")}
                  className="mt-1 inline-flex items-center gap-1 text-xs text-[#36A372] hover:underline"
                >
                  <AppIcon icon={Paperclip} size={12} />
                  {r.attachment_name}
                </button>
              ) : null}
              <p className="mt-1 text-xs text-gray-400">
                by Officer #{r.responded_by ?? "?"} · {formatDate(r.created_at)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-5 text-sm text-gray-400">No responses yet.</p>
      )}

      {/* Form */}
      <form onSubmit={submit} className="space-y-3 border-t border-gray-100 pt-4">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Andika response…"
          rows={3}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#36A372]"
        />

        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-xs text-gray-700 hover:bg-gray-50">
            <AppIcon icon={FileText} size={14} />
            {file ? file.name : "Attach file"}
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
          {file ? (
            <button
              type="button"
              onClick={() => {
                setFile(null);
                if (fileRef.current) fileRef.current.value = "";
              }}
              className="text-xs text-gray-500 hover:text-red-600"
            >
              Remove
            </button>
          ) : null}
        </div>

        {error ? <p className="text-sm text-red-700">{error}</p> : null}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#36A372] py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2F8E63] disabled:opacity-50"
        >
          <AppIcon icon={Send} size={16} />
          {loading ? "Submitting…" : "Submit response"}
        </button>
      </form>
    </div>
  );
}
