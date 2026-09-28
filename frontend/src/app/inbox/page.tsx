"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/session-provider";

export default function InboxRedirect() {
  const { session } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session.department) router.replace(`/departments/${session.department}`);
    else router.replace("/departments");
  }, [session, router]);
  return null;
}
