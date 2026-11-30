"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { PlatformReport } from "@/components/platform/PlatformPanels";
import { api } from "@/lib/api";

type BriefItem = { key: string; title: string; sentence: string };

export default function ReportPage() {
  const [role, setRole] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      setRole(JSON.parse(localStorage.getItem("intellipost.user") || "null")?.role || null);
    } catch {
      setRole(null);
    }
    setReady(true);
  }, []);

  if (!ready) {
    return (
      <MainLayout title="Report">
        <p className="text-sm text-gray-500">Loading…</p>
      </MainLayout>
    );
  }
  if (role === "super_admin") return <PlatformReport />;
  if (role === "org_head" || role === "auditor") return <OfficeReport />;
  return <ReportDenied />;
}

function ReportDenied() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/");
  }, [router]);
  return (
    <MainLayout title="Report">
      <p className="text-sm text-gray-500">This account does not receive the office report.</p>
    </MainLayout>
  );
}

function OfficeReport() {
  const [brief, setBrief] = useState<BriefItem[]>([]);
  const [headline, setHeadline] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const { data } = await api.get<{ headline?: string; brief?: BriefItem[] }>("/insights");
        if (cancelled) return;
        setHeadline(data.headline || "");
        setBrief(data.brief || []);
      } catch {
        if (!cancelled) setError("The preview could not be loaded. The PDF can still be downloaded.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function downloadReport() {
    setExporting(true);
    setError("");
    try {
      const res = await api.get("/report", { responseType: "blob" });
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const url = URL.createObjectURL(res.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `intellipost-office-report-${stamp}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Could not download the office report.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <MainLayout title="Office report" subtitle="A PDF for the next management meeting">
      <div className="space-y-6">
        <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
          <p className="text-sm leading-6 text-gray-700">
            This report is for the signed-in organization. It names what to do first, where the hours go, and what each department should clear.
          </p>
          <button
            type="button"
            onClick={downloadReport}
            disabled={exporting}
            className="mt-4 inline-flex h-11 items-center gap-2 rounded-lg bg-[#36A372] px-5 text-sm font-medium text-white transition-colors hover:bg-[#2F8E63] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={16} className="text-white" strokeWidth={1.65} />
            {exporting ? "Preparing…" : "Download office report (PDF)"}
          </button>
          {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
        </section>

        <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Preview</p>
          {loading ? (
            <p className="mt-3 text-sm text-gray-500">Loading the findings…</p>
          ) : (
            <>
              {headline ? <p className="mt-3 text-sm leading-6 text-gray-900">{headline}</p> : null}
              <ol className="mt-4 space-y-4">
                {brief.map((item) => (
                  <li key={item.key} className="border-l-2 border-[#36A372] pl-4">
                    <p className="text-xs font-medium text-[#206244]">{item.title}</p>
                    <p className="mt-1 text-sm leading-6 text-gray-900">{item.sentence}</p>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </div>
    </MainLayout>
  );
}
