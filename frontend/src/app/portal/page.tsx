"use client";

import { useRouter } from "next/navigation";
import { Building2, FileUp, Inbox } from "lucide-react";
import { LogoMark, IconWell } from "@/components/ui/AppIcon";
import { useSession } from "@/components/session-provider";

export default function PortalPage() {
  const router = useRouter();
  const { setSession } = useSession();

  return (
    <div className="min-h-dvh bg-[#F0EBE9] px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex items-center gap-3">
          <LogoMark />
          <div>
            <h1 className="font-display text-2xl sm:text-3xl">IntelliPost</h1>
            <p className="text-sm text-gray-600">Choose your desk. Letters move between offices, not only through the registrar.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <button
            onClick={() => {
              setSession({ role: "registrar", displayName: "Registrar", officeName: "Central Registry" });
              router.push("/");
            }}
            className="rounded-xl border border-gray-200 bg-white p-5 text-left hover:border-[#36A372]"
          >
            <IconWell icon={FileUp} />
            <h2 className="font-display mt-4 text-lg">Central Registry</h2>
            <p className="mt-1 text-sm text-gray-600">Receive physical/digital mail, run AI routing, human review, dispatch.</p>
          </button>

          <button
            onClick={() => {
              setSession({
                role: "sender",
                displayName: "Originating officer",
                officeName: "Any ministry / agency",
              });
              router.push("/send");
            }}
            className="rounded-xl border border-gray-200 bg-white p-5 text-left hover:border-[#36A372]"
          >
            <IconWell icon={Inbox} />
            <h2 className="font-display mt-4 text-lg">Send a letter</h2>
            <p className="mt-1 text-sm text-gray-600">Officers in any office lodge a memo or inquiry. AI proposes the destination.</p>
          </button>

          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <IconWell icon={Building2} />
            <h2 className="font-display mt-4 text-lg">Department inbox</h2>
            <p className="mt-1 text-sm text-gray-600">
              After you sign in, every department in your organization opens the same letter desk.
            </p>
            <button
              onClick={() => router.push("/login")}
              className="mt-4 min-h-11 w-full rounded-lg bg-[#36A372] text-sm font-medium text-white"
            >
              Sign in to open departments
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
