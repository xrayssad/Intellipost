export type UserRole = "registrar" | "sender" | "officer";

export const DEPARTMENTS = [
  { slug: "finance", name: "Finance", backend: "finance", office: "Treasury & Accounts" },
  { slug: "human-resources", name: "Human Resources", backend: "human_resource", office: "Public Service" },
  { slug: "procurement", name: "Procurement", backend: "procurement", office: "Supplies Unit" },
  { slug: "legal", name: "Legal", backend: "legal", office: "Attorney desk" },
  { slug: "administration", name: "Administration", backend: "administration", office: "Registry & records" },
  { slug: "ict", name: "ICT", backend: "ict", office: "Systems unit" },
  { slug: "health", name: "Health", backend: "health", office: "Medical services" },
  { slug: "education", name: "Education", backend: "education", office: "Curriculum & schools" },
] as const;

export type DeptSlug = (typeof DEPARTMENTS)[number]["slug"];

const KEY = "intellipost.session";

export type Session = {
  role: UserRole;
  department?: DeptSlug;
  displayName: string;
  officeName: string;
};

export const defaultSession: Session = {
  role: "registrar",
  displayName: "Registrar",
  officeName: "Central Registry",
};

export function loadSession(): Session {
  if (typeof window === "undefined") return defaultSession;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...defaultSession, ...JSON.parse(raw) } : defaultSession;
  } catch {
    return defaultSession;
  }
}

export function saveSession(session: Session) {
  localStorage.setItem(KEY, JSON.stringify(session));
}

export function deptBySlug(slug: string) {
  return DEPARTMENTS.find((d) => d.slug === slug);
}

export function deptByBackend(backend?: string) {
  if (!backend) return undefined;
  return DEPARTMENTS.find((d) => d.backend === backend || d.slug === backend);
}
