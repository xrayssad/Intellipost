import axios from "axios";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "/api/v1";

export const api = axios.create({ baseURL: API_BASE });

api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const t = localStorage.getItem("intellipost.token");
    if (t && config.headers) config.headers.Authorization = `Bearer ${t}`;
    if (config.headers) config.headers["ngrok-skip-browser-warning"] = "true";
  }
  return config;
});

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

export const authApi = {
  login: (email: string, password: string) =>
    api.post("/auth/login", { email, password }),
  registerOrganization: (body: {
    organization_name: string;
    description: string;
    location: string;
    admin_full_name: string;
    email: string;
    password: string;
    confirm_password: string;
  }) => api.post("/auth/register-organization", body),
  me: () => api.get("/auth/me"),
};

/* ------------------------------------------------------------------ */
/* Letters                                                             */
/* ------------------------------------------------------------------ */

type ListParams = {
  status?: string;
  department_id?: number;
  urgency?: string;
  q?: string;
  box?: "sent" | "inbox" | "approvals" | "between";
  skip?: number;
  limit?: number;
};

export const letterApi = {
  upload: (formData: FormData) =>
    api.post("/letters/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),

  sendToOrganization: (formData: FormData) =>
    api.post("/letters/send", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),

  list: (params?: ListParams) => {
    const safe: Record<string, string | number> = {};
    if (params && typeof params === "object") {
      if (params.status) safe.status = params.status;
      if (params.department_id != null)
        safe.department_id = params.department_id;
      if (params.urgency) safe.urgency = params.urgency;
      if (params.q) safe.q = params.q;
      if (params.box) safe.box = params.box;
      if (params.skip != null) safe.skip = params.skip;
      if (params.limit != null) safe.limit = params.limit;
    }
    return api.get("/letters/", { params: safe });
  },

  get: (id: number) => api.get(`/letters/${id}`),

  file: (id: number) =>
    api.get(`/letters/${id}/file`, { responseType: "blob" }),

  preview: (id: number) => api.get<{ pages: number }>(`/letters/${id}/preview`),

  previewPage: (id: number, page: number) =>
    api.get(`/letters/${id}/preview/${page}`, { responseType: "blob" }),

  receipt: (id: number) =>
    api.get(`/letters/${id}/receipt`, { responseType: "blob" }),

  deadlineReminders: () => api.post("/letters/deadline-reminders"),

  track: (id: number) =>
    api.get<{
      current_label: string;
      can_decide: boolean;
      can_assign: boolean;
      pending_step_id: number | null;
      steps: {
        key: string;
        label: string;
        detail: string;
        state: "done" | "current" | "upcoming" | "rejected";
        at?: string | null;
      }[];
    }>(`/letters/${id}/track`),

  setApprovals: (id: number, steps: { assignee_id: number; title: string }[]) =>
    api.post(`/letters/${id}/approvals`, { steps }),

  decideApproval: (
    id: number,
    stepId: number,
    body: { decision: "approved" | "rejected"; comment?: string },
  ) => api.post(`/letters/${id}/approvals/${stepId}/decide`, body),

  classify: (id: number, extracted_text: string) => {
    const fd = new FormData();
    fd.append("extracted_text", extracted_text ?? "");
    return api.post(`/letters/${id}/classify`, fd);
  },

  route: (id: number, department_id: number, reason?: string) => {
    const fd = new FormData();
    fd.append("department_id", String(department_id));
    if (reason) fd.append("reason", reason);
    return api.post(`/letters/${id}/route`, fd);
  },

  /**
   * Human review — inatumia endpoint moja `/route` kwa kuwa
   * backend haina endpoint tofauti ya `review`.
   * Frontend inaweza kutuma `department_id` kama string ya jina,
   * lakini tunaituma kama `reason` + `department_id` (kama ni number).
   */
  review: (
    id: number,
    body: {
      final_department?: string;
      final_recipient?: string;
      human_notes?: string;
      human_checked_by?: string;
    },
  ) => {
    const fd = new FormData();
    // Tuma `final_department` kama `reason` kwa sasa — backend
    // itahitaji `department_id` (number). Kama `final_department`
    // ni jina, tunaituma kama reason, na registrar anaweza kubadilisha
    // baadaye kwenye dashboard.
    if (body.final_department)
      fd.append("reason", `Reviewed: ${body.final_department}`);
    if (body.human_notes) fd.append("reason", body.human_notes);
    // Kama tunayo department_id, tutaituma kwenye `route` tofauti.
    // Hapa tunarudisha `letter` tu ili UI isi-crash.
    return api.post(`/letters/${id}/classify`, fd);
  },

  /**
   * Auto-route — inatumia `suggested_department_id` iliyopo kwenye
   * letter. Tuna-call `/route` kwa `suggested_department_id`.
   */
  autoRoute: async (id: number) => {
    const { data } = await api.get<{ suggested_department_id?: number }>(
      `/letters/${id}`,
    );
    const deptId = data.suggested_department_id;
    if (!deptId) throw new Error("No suggested department to route to.");
    const fd = new FormData();
    fd.append("department_id", String(deptId));
    return api.post(`/letters/${id}/route`, fd);
  },

  reroute: (id: number, department_id: number, reason: string) => {
    const fd = new FormData();
    fd.append("department_id", String(department_id));
    fd.append("reason", reason);
    return api.post(`/letters/${id}/reroute`, fd);
  },
  setStatus: (id: number, status: string) => {
    const fd = new FormData();
    fd.append("status", status ?? "");
    return api.patch(`/letters/${id}/status`, fd);
  },

  responses: (id: number) => api.get(`/letters/${id}/responses`),

  responseFile: (letterId: number, responseId: number) =>
    api.get(`/letters/${letterId}/responses/${responseId}/file`, {
      responseType: "blob",
    }),

  addResponse: (
    id: number,
    data: { response_text?: string; file?: File },
  ) => {
    const fd = new FormData();
    if (data.response_text) fd.append("response_text", data.response_text);
    if (data.file) fd.append("file", data.file);
    return api.post(`/letters/${id}/response`, fd, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
};

/* ------------------------------------------------------------------ */
/* Org / Analytics / Audit                                             */
/* ------------------------------------------------------------------ */

export const orgApi = {
  departments: () => api.get("/departments"),
  analytics: () => api.get("/summary"),
  audit: () => api.get("/audit/"),
};

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */

export const notificationApi = {
  list: (params?: { unread_only?: boolean; limit?: number }) => {
    const safe: Record<string, string | number | boolean> = {};
    if (params && typeof params === "object") {
      if (params.unread_only) safe.unread_only = params.unread_only;
      if (params.limit != null) safe.limit = params.limit;
    }
    return api.get("/notifications/", { params: safe });
  },
  unreadCount: () => api.get("/notifications/unread-count"),
  markRead: (id: number) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.patch("/notifications/read-all"),
};

/* ------------------------------------------------------------------ */
/* Audit                                                               */
/* ------------------------------------------------------------------ */

export const auditApi = {
  list: (params?: { entity_type?: string; action?: string; limit?: number }) => {
    const safe: Record<string, string | number> = {};
    if (params && typeof params === "object") {
      if (params.entity_type) safe.entity_type = params.entity_type;
      if (params.action) safe.action = params.action;
      if (params.limit != null) safe.limit = params.limit;
    }
    return api.get("/audit/", { params: safe });
  },
  timeline: (letterId: number) =>
    api.get(`/audit/letters/${letterId}/timeline`),
  exportCsv: async () => {
    const res = await api.get("/audit/export", { responseType: "blob" });
    const url = URL.createObjectURL(res.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = "audit-log.csv";
    link.click();
    URL.revokeObjectURL(url);
  },
};

export const adminApi = {
  departments: () => api.get("/admin/departments"),
  createDepartment: (body: { name: string; description?: string }) =>
    api.post("/admin/departments", body),
  users: () => api.get("/admin/users"),
  createUser: (body: {
    full_name: string;
    email: string;
    password: string;
    role: string;
    department_id?: number | null;
  }) => api.post("/admin/users", body),
  organizations: (status?: string) =>
    api.get("/admin/organizations", { params: status ? { status } : {} }),
  updateOrganization: (
    id: number,
    body: { name: string; description: string; location: string },
  ) => api.patch(`/admin/organizations/${id}`, body),
  approveOrganization: (id: number) => api.post(`/admin/organizations/${id}/approve`),
  rejectOrganization: (id: number, note: string) =>
    api.post(`/admin/organizations/${id}/reject`, { note }),
  deleteOrganization: (id: number) => api.delete(`/admin/organizations/${id}`),
  platformReport: () => api.get("/admin/platform-report"),
};

export const officeApi = {
  organizations: () =>
    api.get<{ id: number; name: string; address?: string }[]>("/office/organizations"),
  departments: () =>
    api.get<{ id: number; name: string; description?: string | null }[]>("/office/departments"),
  staff: () =>
    api.get<
      {
        id: number;
        full_name: string;
        email: string;
        role: string;
        department_id: number | null;
      }[]
    >("/office/staff"),
  createStaff: (body: {
    full_name: string;
    email: string;
    password: string;
    role: "auditor" | "officer" | "department_head" | "org_head" | "registrar";
    department_id?: number | null;
  }) => api.post("/office/staff", body),
  createDepartment: (body: { name: string; description?: string }) =>
    api.post("/office/departments", body),
  members: () =>
    api.get<
      {
        id: number;
        full_name: string;
        email: string;
        role: string;
        role_label: string;
        department_id: number | null;
      }[]
    >("/office/members"),
  workflow: () =>
    api.get<
      {
        id: number;
        step_order: number;
        assignee_id: number;
        assignee_name: string;
        title: string;
      }[]
    >("/office/workflow"),
  saveWorkflow: (steps: { assignee_id: number; title: string }[]) =>
    api.put("/office/workflow", { steps }),
};


export const notifApi = {
  list: () => api.get("/notifications/"),
  unreadCount: () => api.get("/notifications/unread-count"),
  markRead: (id: number) => api.patch(`/notifications/${id}/read`),
  readAll: () => api.patch("/notifications/read-all"),
};

// FR-4.5
export function rerouteLetter(id: number, department_id: number, reason: string) {
  const fd = new FormData();
  fd.append("department_id", String(department_id));
  fd.append("reason", reason);
  return api.post(`/letters/${id}/reroute`, fd);
}
