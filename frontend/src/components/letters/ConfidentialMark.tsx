import { Lock } from "lucide-react";
import { Letter } from "@/types/letter";

export function ConfidentialBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F0EBE9] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#1C1917]">
      <Lock size={11} strokeWidth={2} aria-hidden="true" />
      Confidential
    </span>
  );
}

export function LetterSubject({
  letter,
}: {
  letter: Pick<Letter, "subject" | "is_confidential">;
}) {
  return (
    <span className="inline-flex max-w-full items-center gap-2">
      <span className="truncate">{letter.subject || "No subject"}</span>
      {letter.is_confidential ? <ConfidentialBadge /> : null}
    </span>
  );
}
