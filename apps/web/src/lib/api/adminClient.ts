import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for the ADM-01 admin area (/api/v1/admin/*) and the public
 * appeal endpoints (/api/v1/auth/appeals). The API refuses anyone who is not an
 * admin; nothing here decides what a person may do.
 */

export type Result<T> = { ok: true; data: T } | { ok: false; status: number | null; code?: string; message?: string; details?: Record<string, unknown> };

async function request<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  try {
    const isForm = typeof FormData !== "undefined" && init?.body instanceof FormData;
    const response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, {
      ...init,
      credentials: "include",
      // A multipart body sets its own Content-Type (with the boundary); a JSON one needs it stated.
      headers: init?.body && !isForm ? { "Content-Type": "application/json" } : undefined,
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string; details?: Record<string, unknown> } } | null;
      return { ok: false, status: response.status, code: body?.error?.code, message: body?.error?.message, details: body?.error?.details };
    }
    return { ok: true, data: (await response.json().catch(() => undefined)) as T };
  } catch {
    return { ok: false, status: null };
  }
}

const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export type Skill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";
export type Role = "LEARNER" | "TEACHER" | "MODERATOR" | "ADMIN";
export type UserStatus = "ACTIVE" | "SUSPENDED" | "BANNED" | "DEACTIVATED";
export type AiType = "EXPLANATION" | "PARAPHRASE_MAP" | "WRITING_ASSESSMENT" | "WRITING_UPGRADE" | "SPEAKING_ASSESSMENT" | "TUTOR_CHAT";
export type AiCounts = Record<AiType, number>;

export type Overview = {
  generatedAt: string;
  users: { total: number; new7Days: number; active7Days: number; suspended: number; banned: number };
  attempts: { last7Days: Record<Skill, number>; last30Days: Record<Skill, number> };
  tutors: { approved: number; pendingApplications: number };
  bookings: { upcoming: number; completedLast30Days: number };
  money: { real: Record<string, number>; test: Record<string, number> };
  queues: {
    pendingTutorApplications: number;
    openDisputes: number;
    pendingReports: number;
    pendingUserReports: number;
    escalatedReports: number;
    manualRefundsDue: number;
    unappliedPayments: number;
    pendingAppeals: number;
    autoSuspendedToReview: number;
  };
  aiUsage: { last7Days: AiCounts };
  /** ADM-03: the last 14 Vietnam days, oldest first. Absent on an older API. */
  trend?: { days: TrendDay[] };
};
export type TrendDay = { date: string; newUsers: number; attempts: number };

export type UserRow = { id: string; email: string; displayName: string | null; role: Role; emailVerified: boolean; status: UserStatus; createdAt: string };
export type Page<T> = { page: number; pageSize: number; total: number; items: T[] };

export type EvidenceRef = { kind: "POST" | "COMMENT" | "BOOKING"; id: string };
export type ReportAgainst = {
  id: string;
  reason: string;
  details: string | null;
  status: "PENDING" | "REVIEWING" | "RESOLVED" | "DISMISSED";
  resolution: string | null;
  createdAt: string;
  evidence: { images: number; refs: EvidenceRef[] };
  reporter: { id: string; displayName: string | null; email: string };
};

export type UserDetail = {
  id: string;
  email: string;
  displayName: string | null;
  role: Role;
  emailVerified: boolean;
  status: UserStatus;
  createdAt: string;
  lastActiveAt: string | null;
  deactivatedAt: string | null;
  suspension: {
    at: string;
    reason: string | null;
    by: { id: string; displayName: string | null } | null;
    automatic: boolean;
    banned: boolean;
    bannedAt: string | null;
    contactedAt: string | null;
    banDeadline: string | null;
  } | null;
  appeals: { id: string; status: "PENDING" | "APPROVED" | "REJECTED"; message: string; imageCount: number; createdAt: string; decisionReason: string | null; decidedAt: string | null }[];
  attempts: Record<Skill, number>;
  tutor: { profileId: string; status: string } | null;
  bookings: { asLearner: number; asTutor: number };
  community: { posts: number; comments: number };
  reportsAgainst: ReportAgainst[];
  /** True on an admin's own page: reports about yourself are never shown. */
  reportsAgainstRedacted?: boolean;
  audit: { id: string; action: string; label: string; reason: string | null; createdAt: string; actor: { id: string; displayName: string | null } | null }[];
  aiUsage: { last7Days: AiCounts; last30Days: AiCounts; recent: { type: AiType; at: string }[] };
};

export type AuditItem = {
  id: string;
  action: string;
  label: string;
  createdAt: string;
  reason: string | null;
  actor: { id: string; displayName: string | null; email: string } | null;
  system: boolean;
  target: { type: string; typeLabel: string; id: string; userId: string | null; name: string | null };
};

export type AppealItem = {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  message: string;
  imageCount: number;
  createdAt: string;
  decidedAt: string | null;
  decisionReason: string | null;
  user: { id: string; email: string; displayName: string | null };
  suspension: { at: string; reason: string | null; automatic: boolean; banned: boolean } | null;
  reports: { id: string; reason: string; details: string | null; status: string; createdAt: string; evidence: { images: number; refs: EvidenceRef[] }; reporter: { id: string; displayName: string | null; email: string } }[];
};

const query = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "") search.set(key, String(value));
  const text = search.toString();
  return text ? `?${text}` : "";
};

export const getOverview = () => request<Overview>("/admin/overview");
export const listUsers = (params: { q?: string; role?: string; status?: string; page?: number }) => request<Page<UserRow>>(`/admin/users${query(params)}`);
export const getUser = (id: string) => request<UserDetail>(`/admin/users/${encodeURIComponent(id)}`);
export const changeRole = (id: string, input: { role: Role; reason: string }) => request<{ role: Role }>(`/admin/users/${encodeURIComponent(id)}/role`, post(input));
export const suspendUser = (id: string, input: { reason: string }) => request<{ suspendedAt: string }>(`/admin/users/${encodeURIComponent(id)}/suspend`, post(input));
export const unsuspendUser = (id: string, input: { reason: string }) => request<unknown>(`/admin/users/${encodeURIComponent(id)}/unsuspend`, post(input));
export const banUser = (id: string, input: { reason: string }) => request<unknown>(`/admin/users/${encodeURIComponent(id)}/ban`, post(input));
export const markContacted = (id: string, input: { note?: string }) => request<unknown>(`/admin/users/${encodeURIComponent(id)}/contacted`, post(input));
export const listAudit = (params: { action?: string; actor?: string; target?: string; page?: number }) => request<Page<AuditItem>>(`/admin/audit${query(params)}`);
export const listAppeals = (params: { status: string; page?: number }) => request<Page<AppealItem>>(`/admin/appeals${query(params)}`);
export const decideAppeal = (id: string, input: { decision: "APPROVE" | "REJECT"; reason: string }) => request<{ status: string }>(`/admin/appeals/${encodeURIComponent(id)}/decision`, post(input));
export const appealImageUrl = (id: string, index: number) => request<{ url: string }>(`/admin/appeals/${encodeURIComponent(id)}/images/${index}`);
/** A screenshot of a report (ADMIN or MODERATOR). */
export const reportEvidenceUrl = (reportId: string, index: number) => request<{ url: string }>(`/moderation/reports/${encodeURIComponent(reportId)}/evidence/${index}`);

// ---- public: a suspended person's appeal (no session; email + password each time) ----

export type AppealStatus = {
  suspendedAt: string;
  reason: string | null;
  banned: boolean;
  deadline: string | null;
  canAppeal: boolean;
  openAppeal: { createdAt: string } | null;
  lastDecision: { status: string; reason: string | null } | null;
  contactEmail: string | null;
};

export const appealStatus = (input: { email: string; password: string }) => request<AppealStatus>("/auth/appeals/status", post(input));

export function submitAppeal(input: { email: string; password: string; message: string; images: File[] }) {
  const form = new FormData();
  form.set("email", input.email);
  form.set("password", input.password);
  form.set("message", input.message);
  for (const image of input.images) form.append("images", image);
  return request<{ id: string }>("/auth/appeals", { method: "POST", body: form });
}

// ---- report a person (learner; multipart) ----

export function reportUser(input: { targetId: string; reason: string; details: string; refs: EvidenceRef[]; images: File[] }) {
  const form = new FormData();
  form.set("targetId", input.targetId);
  form.set("reason", input.reason);
  form.set("details", input.details);
  if (input.refs.length) form.set("refs", JSON.stringify(input.refs));
  for (const image of input.images) form.append("images", image);
  return request<{ id: string }>("/community/user-reports", { method: "POST", body: form });
}

// ---- ADM-02: content visibility ----

export type ContentStatus = "PUBLISHED" | "DRAFT" | "HIDDEN" | "ARCHIVED";
export type ContentTargetStatus = "PUBLISHED" | "HIDDEN" | "ARCHIVED";
export type ContentItem = {
  skill: Skill;
  /** The authored slug: the id the status endpoints take and the learner page uses. */
  id: string;
  title: string;
  /** Filter key: writing `task1|task2`, speaking `part1|part2|part3|mock`; null for Reading and Listening. */
  type: string | null;
  typeLabel: string;
  detail: string;
  status: ContentStatus;
  statusLabel: string;
  canArchive: boolean;
  attempts: { total: number; last30Days: number; inProgressLearners: number };
  updatedAt: string | null;
};
export type ContentList = Page<ContentItem> & { skill: Skill; canArchive: boolean; statusTotals: Partial<Record<ContentStatus, number>> };
export type BulkContentResult = {
  status: ContentTargetStatus;
  changed: number;
  unchanged: number;
  failed: number;
  results: { id: string; ok: boolean; changed: boolean; error?: { code: string; message: string } }[];
};

export const listContent = (params: { skill: Skill; status?: string; type?: string; q?: string; page?: number }) => request<ContentList>(`/admin/content${query(params)}`);
export const setContentStatus = (skill: Skill, id: string, input: { status: ContentTargetStatus; reason?: string }) =>
  request<{ item: ContentItem; changed: boolean; from: ContentStatus; inProgressLearners: number }>(`/admin/content/${skill}/${encodeURIComponent(id)}/status`, post(input));
export const bulkSetContentStatus = (skill: Skill, input: { ids: string[]; status: ContentTargetStatus; reason?: string }) => request<BulkContentResult>(`/admin/content/${skill}/bulk-status`, post(input));
