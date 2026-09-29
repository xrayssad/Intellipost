"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { LogoMark } from "@/components/ui/AppIcon";
import { authApi } from "@/lib/api";
import { getErrorMessage } from "@/types/api";
import { notifyUserChanged } from "@/components/layout/NavLinks";

type Slide = {
  src: string;
  alt: string;
  caption: string;
  subcaption: string;
};

const SLIDES: Slide[] = [
  {
    src: "/Intel1.jpeg",
    alt: "IntelliPost registry overview",
    caption: "Every letter, tracked end to end.",
    subcaption: "OCR, classification and routing — in one place.",
  },
  {
    src: "/Intel2.jpeg",
    alt: "IntelliPost routing workflow",
    caption: "Route with confidence.",
    subcaption: "Human in the loop, AI in the background.",
  },
];

const SLIDE_DURATION_MS = 7000;

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("registrar@gov.test");
  const [password, setPassword] = useState("Registrar@123");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { data } = await authApi.login(email, password);
      localStorage.setItem("intellipost.token", data.access_token);
      localStorage.setItem("intellipost.user", JSON.stringify(data.user));
      notifyUserChanged();
      const role = data.user.role;
      const home =
        role === "officer" || role === "department_head"
          ? "/inbox"
          : role === "auditor"
            ? "/letters"
            : "/";
      router.push(home);
    } catch (err) {
      setError(getErrorMessage(err, "Invalid email or password. Confirm the API is running on port 8000."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#F0EBE9] px-4 py-10">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.12)] lg:grid-cols-2">
        {/* ============== LEFT: Credentials ============== */}
        <div className="flex flex-col justify-center px-8 py-12 sm:px-12 lg:px-14">
          <div className="mb-8 flex items-center gap-3">
            <LogoMark />
            <div>
              <h1 className="font-display text-xl leading-tight text-[#1C1917]">
                IntelliPost
              </h1>
              <p className="text-xs text-gray-500">
                Official correspondence routing
              </p>
            </div>
          </div>

          <div className="mb-7">
            <h2 className="font-display text-[26px] leading-tight text-[#1C1917]">
              Sign in
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Use your registry credentials to continue.
            </p>
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-500"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3.5 text-sm text-[#1C1917] outline-none transition-colors placeholder:text-gray-400 focus:border-[#36A372]"
                required
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <label
                  htmlFor="password"
                  className="block text-xs font-medium uppercase tracking-wide text-gray-500"
                >
                  Password
                </label>
                <a
                  href="/forgot-password"
                  className="text-xs text-gray-500 hover:text-[#36A372]"
                >
                  Forgot?
                </a>
              </div>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 w-full rounded-lg border border-gray-300 bg-white pl-3.5 pr-11 text-sm text-[#1C1917] outline-none transition-colors placeholder:text-gray-400 focus:border-[#36A372]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-gray-400 transition-colors hover:text-gray-700"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error ? (
              <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            ) : null}

            <p className="text-center text-sm text-gray-500">
              Organization not on the platform yet?{" "}
              <Link href="/register" className="font-medium text-[#206244]">
                Register it
              </Link>
            </p>
            <button
              type="submit"
              disabled={loading}
              className="mt-2 inline-flex h-11 w-full items-center justify-center rounded-lg bg-[#36A372] text-sm font-semibold text-white transition-colors hover:bg-[#2F8E63] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="mt-8 border-t border-gray-100 pt-5">
            <p className="text-[11px] uppercase tracking-wide text-gray-400">
              Demo accounts
            </p>
            <dl className="mt-2 space-y-1 text-xs text-gray-500">
              <div className="flex justify-between gap-4">
                <dt className="font-mono">registrar@gov.test</dt>
                <dd className="font-mono text-gray-400">Registrar@123</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="font-mono">finance@gov.test</dt>
                <dd className="font-mono text-gray-400">Officer@123</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="font-mono">auditor@gov.test</dt>
                <dd className="font-mono text-gray-400">Auditor@123</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* ============== RIGHT: Slideshow ============== */}
        <div className="relative hidden min-h-[520px] overflow-hidden bg-[#0B1F17] lg:block">
          <Slideshow slides={SLIDES} durationMs={SLIDE_DURATION_MS} />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/25" />
          <div className="pointer-events-none absolute bottom-0 left-0 right-0 p-8 text-white">
            <p className="font-display text-2xl leading-tight">
              The registry, reimagined.
            </p>
            <p className="mt-1.5 max-w-xs text-xs text-white/75">
              Track every letter from intake to action — with human oversight at
              every step.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- */
/* Slideshow — crossfade + Ken Burns zoom                                */
/* -------------------------------------------------------------------- */

function Slideshow({
  slides,
  durationMs,
}: {
  slides: Slide[];
  durationMs: number;
}) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setActive((i) => (i + 1) % slides.length);
    }, durationMs);
    return () => window.clearInterval(id);
  }, [slides.length, durationMs]);

  return (
    <div className="absolute inset-0">
      {slides.map((slide, i) => {
        const isActive = i === active;
        return (
          <div
            key={slide.src}
            aria-hidden={!isActive}
            className={`absolute inset-0 transition-opacity duration-[1400ms] ease-in-out ${
              isActive ? "opacity-100" : "opacity-0"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={slide.src}
              alt={slide.alt}
              className={`h-full w-full object-cover will-change-transform ${
                isActive
                  ? "animate-[kenburns_7s_ease-out_forwards]"
                  : "scale-100"
              }`}
              loading={i === 0 ? "eager" : "lazy"}
              decoding="async"
            />
            <div
              className={`absolute left-8 right-8 top-8 transition-all duration-700 ${
                isActive
                  ? "translate-y-0 opacity-100"
                  : "-translate-y-2 opacity-0"
              }`}
            >
              <p className="font-display text-xl text-white drop-shadow">
                {slide.caption}
              </p>
              <p className="mt-1 max-w-xs text-xs text-white/80 drop-shadow">
                {slide.subcaption}
              </p>
            </div>
          </div>
        );
      })}

      <div className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5">
        {slides.map((slide, i) => (
          <button
            key={slide.src}
            type="button"
            aria-label={`Go to slide ${i + 1}`}
            onClick={() => setActive(i)}
            className={`h-1 rounded-full transition-all duration-500 ${
              i === active
                ? "w-7 bg-white"
                : "w-2.5 bg-white/40 hover:bg-white/70"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
