"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  useSyncExternalStore,
} from "react";
import {
  defaultSession,
  loadSession,
  saveSession,
  type Session,
} from "@/lib/org";

const Ctx = createContext<{
  session: Session;
  setSession: (s: Session) => void;
}>({ session: defaultSession, setSession: () => {} });

const STORAGE_EVENT = "intellipost:session-changed";

function subscribe(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener(STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(STORAGE_EVENT, callback);
  };
}

function getSnapshot(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem("intellipost.session") || "";
  } catch {
    return "";
  }
}

function getServerSnapshot(): string {
  return "";
}

function parseSession(raw: string): Session {
  if (!raw) return defaultSession;
  try {
    return { ...defaultSession, ...JSON.parse(raw) };
  } catch {
    return defaultSession;
  }
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const session = parseSession(raw);
  const [override, setOverride] = useState<Session | null>(null);

  const setSession = useCallback((s: Session) => {
    saveSession(s);
    setOverride(s);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(STORAGE_EVENT));
    }
  }, []);

  const effective = override ?? session;

  return (
    <Ctx.Provider value={{ session: effective, setSession }}>
      {children}
    </Ctx.Provider>
  );
}

export function useSession() {
  return useContext(Ctx);
}
