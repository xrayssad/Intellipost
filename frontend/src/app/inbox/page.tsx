"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function InboxRedirect() {
  const router = useRouter();
  useEffect(() => {
    try {
      const user = JSON.parse(localStorage.getItem("intellipost.user") || "null");
      if (user?.department_id) {
        router.replace(`/departments/${user.department_id}`);
        return;
      }
    } catch {
      /* fall through to the department list */
    }
    router.replace("/departments");
  }, [router]);
  return null;
}
