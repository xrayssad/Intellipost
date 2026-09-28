"use client";

import { useState } from "react";
import Link from "next/link";
import { LogoMark } from "@/components/ui/AppIcon";
import { authApi } from "@/lib/api";
import { getErrorMessage } from "@/types/api";

export default function RegisterPage() {
  const [organizationName, setOrganizationName] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [adminName, setAdminName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("Password and confirmation do not match.");
      return;
    }
    setLoading(true);
    try {
      const { data } = await authApi.registerOrganization({
        organization_name: organizationName,
        description,
        location,
        admin_full_name: adminName,
        email,
        password,
        confirm_password: confirmPassword,
      });
      setDone(data.message || "Request sent.");
    } catch (err) {
      setError(getErrorMessage(err, "Could not send the request."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#F0EBE9] px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white px-8 py-10 shadow-sm">
        <div className="mb-8 flex items-center gap-3">
          <LogoMark />
          <div>
            <h1 className="font-display text-xl text-[#1C1917]">IntelliPost</h1>
            <p className="text-xs text-gray-500">Register an organization</p>
          </div>
        </div>
        {done ? (
          <div>
            <h2 className="font-display text-2xl text-[#1C1917]">Request sent</h2>
            <p className="mt-3 text-sm leading-6 text-gray-700">{done}</p>
            <p className="mt-2 text-sm leading-6 text-gray-500">
              The platform admin approves it in the app. No confirmation email is sent. After approval, sign in and the confirmation is in your notifications.
            </p>
            <Link href="/login" className="mt-6 inline-flex h-11 items-center text-sm font-medium text-[#206244]">
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-3">
            <h2 className="font-display text-2xl text-[#1C1917]">Join the platform</h2>
            <p className="text-sm text-gray-500">
              The organization admin submits this. A platform admin approves or rejects it before anyone can sign in.
            </p>
            <Field label="Organization name" value={organizationName} onChange={setOrganizationName} />
            <label className="block text-sm font-medium text-gray-800">
              Short description
              <textarea
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                maxLength={500}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal"
              />
            </label>
            <Field label="Location" value={location} onChange={setLocation} />
            <Field label="Your name" value={adminName} onChange={setAdminName} />
            <Field label="Email" value={email} onChange={setEmail} type="email" />
            <Field label="Password" value={password} onChange={setPassword} type="password" />
            <Field label="Confirm password" value={confirmPassword} onChange={setConfirmPassword} type="password" />
            {error ? <p className="text-sm text-red-700">{error}</p> : null}
            <button
              disabled={loading}
              className="mt-2 h-11 w-full rounded-lg bg-[#36A372] text-sm font-semibold text-white disabled:opacity-60"
            >
              {loading ? "Sending…" : "Submit request"}
            </button>
            <Link href="/login" className="block text-center text-sm text-[#206244]">
              Already approved? Sign in
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <label className="block text-sm font-medium text-gray-800">
      {label}
      <input
        required
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal"
      />
    </label>
  );
}
