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
  /** From reviews of lessons that took place; null before the first one. */
  rating: { average: number; count: number } | null;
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
    defaultMeetingUrl: string | null;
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
  hasPhoto: boolean;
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

type TutorPage = { page: number; pageSize: number; total: number; items: TutorCard[] };

function listTutorsPage(query: { skill?: Skill; page?: number }): Promise<Result<TutorPage>> {
  const params = new URLSearchParams();
  if (query.skill) params.set("skill", query.skill);
  if (query.page && query.page > 1) params.set("page", String(query.page));
  return request(`/tutors?${params.toString()}`);
}

/**
 * The directory is paged by number (24 a page). With no `page` this reads every
 * page so the learner browses the whole directory, not just the first 24.
 */
export async function listTutors(query: { skill?: Skill; page?: number }): Promise<Result<TutorPage>> {
  if (query.page) return listTutorsPage(query);

  const first = await listTutorsPage(query);
  if (!first.ok) return first;

  const items = [...first.data.items];
  for (let page = 2; items.length < first.data.total && page <= 50; page += 1) {
    const next = await listTutorsPage({ ...query, page });
    if (!next.ok) return next;
    if (next.data.items.length === 0) break;
    items.push(...next.data.items);
  }
  // Defensive: a tutor appearing on two pages (list changed mid-read) shows once.
  const unique = [...new Map(items.map((item) => [item.id, item])).values()];
  return { ok: true, data: { ...first.data, items: unique } };
}

export function getTutor(id: string): Promise<Result<TutorCard & { bio: string }>> {
  return request(`/tutors/${encodeURIComponent(id)}`);
}

export function getMyApplication(): Promise<Result<MyApplication>> {
  return request("/tutors/me");
}

export function updateMyApplication(
  input: Partial<Pick<NonNullable<MyApplication["profile"]>, "headline" | "bio" | "specialties" | "ieltsOverall" | "teachingYears" | "languages" | "hourlyRateVnd" | "defaultMeetingUrl">>,
): Promise<Result<MyApplication>> {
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

export function reviewTutor(
  id: string,
  decision: ReviewDecision,
  note: string,
  checks?: { photoClearFace: true; ieltsResultMatches: true; videoInterviewed: true },
): Promise<Result<{ status: TutorStatus }>> {
  return request(`/admin/tutors/${encodeURIComponent(id)}/review`, json("POST", checks ? { decision, note, checks } : { decision, note }));
}

// ---- TUT-02 / PAY-01: booking and paying ---------------------------------------

export type WeeklySlot = { weekday: number; startMinute: number; durationMinutes: number };
export type OpenSlots = { timeZone: string; hourlyRateVnd: number | null; paymentsAvailable: boolean; testMode: boolean; paymentProvider?: string; slots: { startsAt: string; endsAt: string }[] };
export type BookingStatus = "PENDING_PAYMENT" | "CONFIRMED" | "CANCELLED" | "EXPIRED" | "COMPLETED";
export type BookingOrder = {
  status: "PENDING" | "PAID" | "REFUNDED" | "EXPIRED" | "CANCELLED";
  amountVnd: number;
  tutorEarningVnd: number;
  testMode: boolean;
  expiresAt: string;
  releasedAt: string | null;
  releaseDueAt: string;
  /** A by-hand refund is owed but not sent yet; or the date it was sent. */
  refundPending?: boolean;
  refundDoneAt?: string | null;
};
export type DisputeReason = "TUTOR_NO_SHOW" | "LESSON_CUT_SHORT" | "NOT_AS_DESCRIBED" | "OTHER";
export type DisputeInfo = { status: "OPEN" | "REFUNDED" | "REJECTED"; reason: DisputeReason; resolution: string | null };

export const DISPUTE_REASON_LABELS: Record<DisputeReason, string> = {
  TUTOR_NO_SHOW: "Tutor không đến",
  LESSON_CUT_SHORT: "Buổi học bị cắt ngắn",
  NOT_AS_DESCRIBED: "Không đúng như mô tả",
  OTHER: "Vấn đề khác",
};

export const DISPUTE_STATUS_LABELS: Record<DisputeInfo["status"], string> = { OPEN: "Đang xem xét", REFUNDED: "Đã hoàn tiền", REJECTED: "Đã xem xét, không hoàn tiền" };

export type LearnerBooking = {
  id: string;
  status: BookingStatus;
  startsAt: string;
  endsAt: string;
  note: string | null;
  cancelReason: string | null;
  // TUT-04: only on a confirmed lesson, and only for its learner and tutor.
  meetingUrl: string | null;
  meetingUrlIsCustom: boolean;
  order: BookingOrder | null;
  dispute: DisputeInfo | null;
  canDispute: boolean;
  review: { rating: number; comment: string | null } | null;
  canReview: boolean;
  tutor: { profileId: string; headline: string; id: string; displayName: string; avatarUrl: string | null };
  paymentReference: string | null;
  refundPolicyHours: number;
};

export type TutorBooking = Omit<LearnerBooking, "tutor" | "paymentReference" | "refundPolicyHours" | "canReview"> & { learner: { id: string; displayName: string; avatarUrl: string | null } };

export type BookResult = { bookingId: string; orderId: string; redirectUrl: string | null; paymentProvider?: string; testMode: boolean; amountVnd: number; commissionVnd: number; tutorEarningVnd: number; holdMinutes: number };

export function getSlots(profileId: string): Promise<Result<OpenSlots>> {
  return request(`/tutors/${encodeURIComponent(profileId)}/slots`);
}

export function bookSlot(profileId: string, startsAt: string, note?: string): Promise<Result<BookResult>> {
  return request(`/tutors/${encodeURIComponent(profileId)}/bookings`, json("POST", note ? { startsAt, note } : { startsAt }));
}

export function myBookings(): Promise<Result<LearnerBooking[]>> {
  return request("/bookings/mine");
}

export function cancelBooking(id: string, reason?: string): Promise<Result<{ status: string; refund: "FULL" | "NONE"; refundManual?: boolean }>> {
  return request(`/bookings/${encodeURIComponent(id)}/cancel`, json("POST", reason ? { reason } : {}));
}

export function getAvailability(): Promise<Result<{ timeZone: string; slots: WeeklySlot[] }>> {
  return request("/tutors/me/availability");
}

export function saveAvailability(slots: WeeklySlot[]): Promise<Result<{ timeZone: string; slots: WeeklySlot[] }>> {
  return request("/tutors/me/availability", json("PUT", { slots }));
}

// TUT-05: whole days the tutor does not teach (date = YYYY-MM-DD in the tutor's zone; the reason is shown only to the tutor).
export type DayOff = { date: string; reason: string | null };
export type DaysOff = { timeZone: string; days: DayOff[] };

export function listDaysOff(): Promise<Result<DaysOff>> {
  return request("/tutors/me/days-off");
}

export function addDaysOff(dates: string[], reason?: string): Promise<Result<DaysOff>> {
  return request("/tutors/me/days-off", json("POST", { dates, ...(reason?.trim() ? { reason: reason.trim() } : {}) }));
}

export function removeDayOff(date: string): Promise<Result<DaysOff>> {
  return request(`/tutors/me/days-off/${encodeURIComponent(date)}`, { method: "DELETE" });
}

/** TUT-04: the longest meeting link the server accepts (real Teams links are long). */
export const MEETING_URL_MAX_LENGTH = 800;

export function setMeetingLink(bookingId: string, url: string | null): Promise<Result<{ meetingUrl: string | null; meetingUrlIsCustom: boolean }>> {
  return request(`/bookings/${encodeURIComponent(bookingId)}/meeting-link`, json("PUT", { url }));
}

export function tutorBookings(): Promise<Result<TutorBooking[]>> {
  return request("/tutors/me/bookings");
}

export type Earnings = { availableVnd: number; heldVnd: number; testAvailableVnd: number; testHeldVnd: number; upcomingLessons: number; commissionBps: number; payoutHoldHours: number };

export function tutorEarnings(): Promise<Result<Earnings>> {
  return request("/tutors/me/earnings");
}

/** PAY-03: money that arrived and could not be applied to an order; an admin resolves it by hand. */
export type UnappliedPayment = {
  id: string;
  provider: string;
  transactionId: string;
  orderId: string | null;
  reason: "UNKNOWN_CODE" | "AMOUNT_MISMATCH" | "ALREADY_SETTLED" | "UNREADABLE" | string;
  amountVnd: number | null;
  memo: string | null;
  receivedAt: string;
  resolvedAt: string | null;
};

export const UNAPPLIED_LABELS: Record<string, string> = {
  UNKNOWN_CODE: "Không khớp đơn nào",
  AMOUNT_MISMATCH: "Sai số tiền",
  ALREADY_SETTLED: "Đơn đã được thanh toán",
  NO_LEARNER: "Người mua không còn tài khoản",
  UNREADABLE: "Không đọc được dữ liệu",
};

export type PaymentsOverview = {
  unapplied?: UnappliedPayment[];
  totals: { account: "LEARNER" | "PLATFORM" | "TUTOR"; testMode: boolean; amountVnd: number }[];
  orders: {
    id: string;
    status: string;
    amountVnd: number;
    commissionBps: number;
    commissionVnd: number;
    tutorEarningVnd: number;
    testMode: boolean;
    /** PREM-01: what the order sold; older servers omit it (a tutor lesson). */
    product?: "TUTOR_LESSON" | "PREMIUM";
    provider: string;
    createdAt: string;
    paidAt: string | null;
    refundedAt: string | null;
    transactionId?: string | null;
    manualRefundDueAt?: string | null;
    manualRefundDoneAt?: string | null;
    refundPendingAt?: string | null;
    learner: { displayName: string | null; email: string } | null;
    booking: { startsAt: string; status: string; tutor: { displayName: string | null } } | null;
  }[];
};

export function resolveUnappliedPayment(eventId: string): Promise<Result<{ resolvedAt: string }>> {
  return request(`/admin/payments/events/${encodeURIComponent(eventId)}/resolve`, json("POST", {}));
}

/** The admin has sent a refund back by hand (payOS has no refund API). */
export function markManualRefundDone(orderId: string): Promise<Result<{ manualRefundDoneAt: string }>> {
  return request(`/admin/payments/${encodeURIComponent(orderId)}/manual-refund-done`, json("POST", {}));
}

export function paymentsOverview(): Promise<Result<PaymentsOverview>> {
  return request("/admin/payments");
}

/** "Thứ 3, 28/10 · 14:00" in the viewer's own time zone. */
export function lessonTime(iso: string): string {
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit" }).format(date);
  const time = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" }).format(date);
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} · ${time}`;
}

export const BOOKING_LABELS: Record<BookingStatus, string> = {
  PENDING_PAYMENT: "Chờ thanh toán",
  CONFIRMED: "Đã xác nhận",
  CANCELLED: "Đã huỷ",
  EXPIRED: "Hết hạn giữ chỗ",
  COMPLETED: "Đã học",
};

// ---- PAY-02: reporting a lesson ------------------------------------------------

export function reportLesson(bookingId: string, reason: DisputeReason, details?: string): Promise<Result<{ id: string; status: string }>> {
  return request(`/bookings/${encodeURIComponent(bookingId)}/dispute`, json("POST", details ? { reason, details } : { reason }));
}

export type DisputeItem = {
  id: string;
  status: DisputeInfo["status"];
  reason: DisputeReason;
  details: string | null;
  resolution: string | null;
  createdAt: string;
  resolvedAt: string | null;
  booking: { id: string; startsAt: string; endsAt: string; note: string | null; order: { amountVnd: number; tutorEarningVnd: number; testMode: boolean; status: string } | null };
  learner: { id: string; displayName: string; avatarUrl: string | null; email: string };
  tutor: { profileId: string; id: string; displayName: string; avatarUrl: string | null; email: string };
};

export function disputeQueue(status: DisputeInfo["status"]): Promise<Result<DisputeItem[]>> {
  return request(`/admin/disputes?status=${status}`);
}

export function resolveDispute(id: string, decision: "REFUND" | "REJECT", note: string): Promise<Result<{ status: string }>> {
  return request(`/admin/disputes/${encodeURIComponent(id)}/resolve`, json("POST", { decision, note }));
}

// ---- TUT-03: reviews ---------------------------------------------------------------

export type TutorReviews = {
  average: number | null;
  count: number;
  items: { id: string; rating: number; comment: string | null; createdAt: string; learner: { id: string; displayName: string; avatarUrl: string | null } }[];
};

export function tutorReviews(profileId: string): Promise<Result<TutorReviews>> {
  return request(`/tutors/${encodeURIComponent(profileId)}/reviews`);
}

export function reviewLesson(bookingId: string, rating: number, comment?: string): Promise<Result<{ id: string }>> {
  return request(`/bookings/${encodeURIComponent(bookingId)}/review`, json("POST", comment ? { rating, comment } : { rating }));
}

const CONTACT_KINDS: Record<string, string> = { phone: "số điện thoại", email: "email", link: "đường link", handle: "Zalo, Telegram hay ứng dụng nhắn tin khác" };

/** The CONTACT_INFO refusal in words: what was found, and why it is not allowed. */
export function contactInfoText(details?: Record<string, unknown>): string {
  const kind = typeof details?.kind === "string" ? CONTACT_KINDS[details.kind] : undefined;
  return `Không ghi ${kind ?? "thông tin liên hệ"} ở đây: học và thanh toán qua IELTS Water để bạn được bảo vệ (hoàn tiền, báo cáo sự cố).`;
}
