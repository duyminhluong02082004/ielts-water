import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for /api/v1/tutors and /api/v1/admin/tutors (TUT-01).
 * Approval is the server's (an admin's) decision; this client only shows it.
 */

export type Skill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";
export type TutorStatus = "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED" | "REJECTED" | "SUSPENDED";
export type IdentityStatus = "NOT_STARTED" | "PENDING" | "VERIFIED" | "FAILED";
export type DocumentKind = "IELTS_RESULT" | "TEACHING_CERTIFICATE" | "DEGREE";
export type ReviewDecision = "APPROVE" | "REQUEST_CHANGES" | "REJECT" | "SUSPEND" | "REINSTATE";

export type TutorCard = {
  id: string;
  tutor: { id: string; displayName: string; avatarUrl: string | null };
  headline: string;
  specialties: Skill[];
  ieltsOverall: number | null;
  teachingYears: number;
  languages: string[];
  hourlyRateVnd: number | null;
  identityVerified: boolean;
  identityTestData: boolean;
  approvedAt: string | null;
};

export type TutorDocument = { id: string; kind: DocumentKind; mimeType: string; fileSize: number; fileName: string; createdAt: string };

export type MyApplication = {
  profile: {
    id: string;
    status: TutorStatus;
    headline: string;
    bio: string;
    specialties: Skill[];
    ieltsOverall: number | null;
    teachingYears: number;
    languages: string[];
    hourlyRateVnd: number | null;
    identityStatus: IdentityStatus;
    identityTestData: boolean;
    identityCheckedAt: string | null;
    submittedAt: string | null;
    reviewedAt: string | null;
    reviewNote: string | null;
    documents: TutorDocument[];
  } | null;
  missing: string[];
  identity: { provider: string; available: boolean; testMode: boolean };
};

export type QueueItem = TutorCard & {
  status: TutorStatus;
  bio: string;
  email: string;
  identityProvider: string | null;
  identityCheckedAt: string | null;
  submittedAt: string | null;
  reviewNote: string | null;
  documents: TutorDocument[];
};

export type Result<T> = { ok: true; data: T } | { ok: false; status: number | null; code?: string; message?: string; details?: Record<string, unknown> };

async function request<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  try {
    const isForm = init?.body instanceof FormData;
    const response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, {
      ...init,
      credentials: "include",
      headers: init?.body && !isForm ? { "Content-Type": "application/json" } : undefined,
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string; details?: Record<string, unknown> } } | null;
      return { ok: false, status: response.status, code: body?.error?.code, message: body?.error?.message, details: body?.error?.details };
    }
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, status: null };
  }
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const SKILL_LABELS: Record<Skill, string> = { READING: "Reading", LISTENING: "Listening", WRITING: "Writing", SPEAKING: "Speaking" };
export const DOCUMENT_LABELS: Record<DocumentKind, string> = { IELTS_RESULT: "Kết quả IELTS (TRF)", TEACHING_CERTIFICATE: "Chứng chỉ giảng dạy", DEGREE: "Bằng cấp" };
export const STATUS_LABELS: Record<TutorStatus, string> = {
  DRAFT: "Bản nháp",
  SUBMITTED: "Đang chờ duyệt",
  CHANGES_REQUESTED: "Cần bổ sung",
  APPROVED: "Đã duyệt",
  REJECTED: "Chưa được duyệt",
  SUSPENDED: "Tạm ẩn",
};

export function avatarSrc(person: { avatarUrl: string | null }): string | null {
  return person.avatarUrl ? `${getApiBaseUrl()}${person.avatarUrl}` : null;
}

export function formatVnd(value: number): string {
  return `${value.toLocaleString("vi-VN")}đ`;
}

export function listTutors(query: { skill?: Skill; page?: number }): Promise<Result<{ page: number; pageSize: number; total: number; items: TutorCard[] }>> {
  const params = new URLSearchParams();
  if (query.skill) params.set("skill", query.skill);
  if (query.page && query.page > 1) params.set("page", String(query.page));
  return request(`/tutors?${params.toString()}`);
}

export function getTutor(id: string): Promise<Result<TutorCard & { bio: string }>> {
  return request(`/tutors/${encodeURIComponent(id)}`);
}

export function getMyApplication(): Promise<Result<MyApplication>> {
  return request("/tutors/me");
}

export function updateMyApplication(input: Partial<Pick<NonNullable<MyApplication["profile"]>, "headline" | "bio" | "specialties" | "ieltsOverall" | "teachingYears" | "languages" | "hourlyRateVnd">>): Promise<Result<MyApplication>> {
  return request("/tutors/me", json("PATCH", input));
}

export function uploadDocument(kind: DocumentKind, file: File): Promise<Result<MyApplication>> {
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", file);
  return request("/tutors/me/documents", { method: "POST", body: form });
}

export function deleteDocument(id: string): Promise<Result<MyApplication>> {
  return request(`/tutors/me/documents/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function openOwnDocument(id: string): Promise<Result<{ url: string }>> {
  return request(`/tutors/me/documents/${encodeURIComponent(id)}/url`);
}

export function startIdentity(): Promise<Result<{ redirectUrl: string; testMode: boolean }>> {
  return request("/tutors/me/identity/start", { method: "POST" });
}

export function completeTestIdentity(reference: string, outcome: "VERIFIED" | "FAILED"): Promise<Result<MyApplication>> {
  return request("/tutors/me/identity/test-complete", json("POST", { reference, outcome }));
}

export function submitApplication(): Promise<Result<MyApplication>> {
  return request("/tutors/me/submit", { method: "POST" });
}

export function reviewQueue(status: TutorStatus): Promise<Result<QueueItem[]>> {
  return request(`/admin/tutors?status=${status}`);
}

export function openReviewDocument(id: string): Promise<Result<{ url: string }>> {
  return request(`/admin/tutors/documents/${encodeURIComponent(id)}/url`);
}

export function reviewTutor(id: string, decision: ReviewDecision, note: string): Promise<Result<{ status: TutorStatus }>> {
  return request(`/admin/tutors/${encodeURIComponent(id)}/review`, json("POST", { decision, note }));
}
