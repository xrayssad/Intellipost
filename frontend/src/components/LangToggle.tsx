"use client";

import { useEffect, useState } from "react";
import { loadLang, saveLang, type Lang } from "@/lib/i18n";

export default function LangToggle() {
  const [lang, setLang] = useState<Lang>("en");

  useEffect(() => {
    setLang(loadLang());
  }, []);

  function toggle() {
    const next: Lang = lang === "en" ? "sw" : "en";
    setLang(next);
    saveLang(next);
    window.dispatchEvent(new Event("intellipost:lang"));
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide text-gray-700 hover:bg-gray-50"
      title="Toggle language"
    >
      {lang === "en" ? "SW" : "EN"}
    </button>
  );
}
