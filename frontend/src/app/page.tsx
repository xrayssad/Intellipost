"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Files, Clock3, CircleCheck, TriangleAlert, ArrowRight, Building2, Send, Users } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { AppIcon, IconWell } from "@/components/ui/AppIcon";
import { Pager, usePaged } from "@/components/ui/Pager";
import { StatGrid } from "@/components/ui/StatGrid";
import { Tabs } from "@/components/ui/Tabs";
import { adminApi, letterApi } from "@/lib/api";
import { Letter } from "@/types/letter";
import { formatDate } from "@/lib/utils";

export default function DashboardPage() {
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
      <MainLayout title="Dashboard">
        <p className="text-sm text-gray-500">Loading…</p>
      </MainLayout>
    );
  }
  if (role === "super_admin") return <PlatformDashboard />;
  return <OfficeDashboard />;
}

function PlatformDashboard() {
  const [orgs, setOrgs] = useState<
    { id: number; name: string; admin: { full_name: string } | null; departments: { id: number }[]; letters_received?: number; letters_sent?: number }[]
  >([]);
  const [moving, setMoving] = useState<Letter[]>([]);
  const [tab, setTab] = useState("organizations");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([adminApi.organizations(), letterApi.list({ box: "between" })])
      .then(([orgRes, letterRes]) => {
        setOrgs(orgRes.data);
        setMoving(letterRes.data);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const orgPage = usePaged(orgs);
  const letterPage = usePaged(moving);
  const departments = orgs.reduce((sum, org) => sum + org.departments.length, 0);

  return (
    <MainLayout title="Platform" subtitle="All organizations, and the letters that move between them">
      <StatGrid
        items={[
          { label: "Organizations", value: orgs.length, icon: Building2 },
          { label: "Departments", value: departments, icon: Files },
          { label: "Letters between offices", value: moving.length, icon: Send },
          { label: "Without an admin", value: orgs.filter((org) => !org.admin).length, icon: Users },
        ]}
      />
      <div className="mb-4">
        <Tabs
          tabs={[
            { id: "organizations", label: "Organizations" },
            { id: "between", label: "Between organizations" },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        {tab === "organizations" ? (
          <>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Organization</th>
                  <th className="px-4 py-3">Admin</th>
                  <th className="px-4 py-3">Departments</th>
                  <th className="px-4 py-3">Received</th>
                  <th className="px-4 py-3">Sent out</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">Loading…</td></tr>
                ) : orgPage.slice.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">No organizations yet.</td></tr>
                ) : (
                  orgPage.slice.map((org) => (
                    <tr key={org.id} className="border-t border-gray-100">
                      <td className="px-4 py-3 font-medium">{org.name}</td>
                      <td className="px-4 py-3">{org.admin?.full_name || "Not assigned"}</td>
                      <td className="px-4 py-3">{org.departments.length}</td>
                      <td className="px-4 py-3">{org.letters_received ?? 0}</td>
                      <td className="px-4 py-3">{org.letters_sent ?? 0}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <Pager {...orgPage} onPage={orgPage.setPage} />
          </>
        ) : (
          <>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">From</th>
                  <th className="px-4 py-3">To</th>
                  <th className="px-4 py-3">Where it is</th>
                </tr>
              </thead>
              <tbody>
                {letterPage.slice.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">No letter has been sent from one organization to another yet.</td></tr>
                ) : (
                  letterPage.slice.map((letter) => (
                    <tr key={letter.id} className="border-t border-gray-100">
                      <td className="px-4 py-3">
                        <Link href={`/letters/${letter.id}`} className="ref-id font-medium text-[#36A372]">{letter.reference_number}</Link>
                      </td>
                      <td className="px-4 py-3">{letter.source_institution || "—"}</td>
                      <td className="px-4 py-3">{letter.receiving_institution || "—"}</td>
                      <td className="px-4 py-3 text-[#206244]">{letter.current_stage || letter.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <Pager {...letterPage} onPage={letterPage.setPage} />
          </>
        )}
      </div>
    </MainLayout>
  );
}

function OfficeDashboard() {
  const [letters, setLetters] = useState<Letter[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    letterApi
      .list()
      .then((res) => setLetters(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const stats = {
    total: letters.length,
    pending: letters.filter((l) => l.status === "pending_review").length,
    routed: letters.filter((l) => l.status === "routed" || l.status === "in_review").length,
    urgent: letters.filter((l) => l.urgency === "high" || l.urgency === "critical").length,
  };

  const recentLetters = letters.slice(0, 6);

  return (
    <MainLayout title="Dashboard" subtitle="This organization’s letters">
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Letters" value={stats.total} icon={Files} />
        <StatCard title="Pending Review" value={stats.pending} icon={Clock3} />
        <StatCard title="Successfully Routed" value={stats.routed} icon={CircleCheck} />
        <StatCard title="Urgent / High" value={stats.urgent} icon={TriangleAlert} />
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
          <h3 className="font-semibold text-gray-900">Recent Letters</h3>
          <Link href="/letters" className="flex items-center gap-1 text-sm text-[#36A372] hover:underline">
            View all <AppIcon icon={ArrowRight} size={16} />
          </Link>
        </div>

        {loading ? (
          <div className="p-8 text-center text-gray-500">Loading...</div>
        ) : recentLetters.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            No letters yet. Upload your first letter to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-6 py-3 text-left font-medium">Reference</th>
                  <th className="px-6 py-3 text-left font-medium">Subject</th>
                  <th className="px-6 py-3 text-left font-medium">Department</th>
                  <th className="px-6 py-3 text-left font-medium">Urgency</th>
                  <th className="px-6 py-3 text-left font-medium">Status</th>
                  <th className="px-6 py-3 text-left font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {recentLetters.map((letter) => (
                  <tr key={letter.id} className="hover:bg-gray-50">
                    <td className="px-6 py-3">
                      <Link href={`/letters/${letter.id}`} className="ref-id font-medium text-[#36A372] hover:underline">
                        {letter.reference_number}
                      </Link>
                    </td>
                    <td className="max-w-xs truncate px-6 py-3">{letter.subject || "—"}</td>
                    <td className="px-6 py-3 capitalize">
                      {letter.suggested_department?.replace("_", " ") || "—"}
                    </td>
                    <td className="px-6 py-3 capitalize">{letter.urgency}</td>
                    <td className="px-6 py-3 capitalize">{letter.status.replace("_", " ")}</td>
                    <td className="px-6 py-3 text-gray-500">{formatDate(letter.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </MainLayout>
  );
}

function StatCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: typeof Files;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">{title}</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
        </div>
        <IconWell icon={icon} />
      </div>
    </div>
  );
}
