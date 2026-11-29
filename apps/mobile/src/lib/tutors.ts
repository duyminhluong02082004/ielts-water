import { API_BASE_URL, api, type ApiFailure, type ApiResult } from "./api";

/**
 * MOB-11 — the tutor marketplace on the app (learner side): the same
 * /api/v1/tutors, /bookings and /payments routes the website uses. Prices,
 * holds, refunds and who may review are all the server's decisions; the app
 * shows them. Applying to be a tutor, the tutor dashboard and the admin
 * queues stay on the website.
 */

export type Skill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";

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

export type OpenSlots = { timeZone: string; hourlyRateVnd: number | null; paymentsAvailable: boolean; testMode: boolean; paymentProvider?: string; slots: { startsAt: string; endsAt: string }[] };

/** PAY-03: how to pay by bank transfer; the QR is a VietQR image. */
export type PaymentInstruction = {
  kind: "BANK_TRANSFER";
  amountVnd: number;
  transferContent: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  qrUrl: string;
  expiresAt: string;
};

export const TRIAL_BANNER = "Thanh toán thử nghiệm bằng chuyển khoản thật – chỉ dùng cho mục đích demo";

export type BookingStatus = "PENDING_PAYMENT" | "CONFIRMED" | "CANCELLED" | "EXPIRED" | "COMPLETED";
export type DisputeReason = "TUTOR_NO_SHOW" | "LESSON_CUT_SHORT" | "NOT_AS_DESCRIBED" | "OTHER";
export type DisputeInfo = { status: "OPEN" | "REFUNDED" | "REJECTED"; reason: DisputeReason; resolution: string | null };

export type LearnerBooking = {
  id: string;
  status: BookingStatus;
  startsAt: string;
  endsAt: string;
  note: string | null;
  cancelReason: string | null;
  order: { status: "PENDING" | "PAID" | "REFUNDED" | "EXPIRED" | "CANCELLED"; amountVnd: number; tutorEarningVnd: number; testMode: boolean; expiresAt: string; releasedAt: string | null; releaseDueAt: string } | null;
  dispute: DisputeInfo | null;
  canDispute: boolean;
  review: { rating: number; comment: string | null } | null;
  canReview: boolean;
  tutor: { profileId: string; headline: string; id: string; displayName: string; avatarUrl: string | null };
  paymentReference: string | null;
  paymentInstruction?: PaymentInstruction | null;
  refundPolicyHours: number;
};

export type BookResult = { bookingId: string; orderId: string; redirectUrl: string | null; instruction?: PaymentInstruction | null; paymentProvider?: string; testMode: boolean; amountVnd: number; commissionVnd: number; tutorEarningVnd: number; holdMinutes: number };

export type TutorReviews = {
  average: number | null;
  count: number;
  items: { id: string; rating: number; comment: string | null; createdAt: string; learner: { id: string; displayName: string; avatarUrl: string | null } }[];
};

export const SKILLS: Skill[] = ["READING", "LISTENING", "WRITING", "SPEAKING"];
export const SKILL_LABELS: Record<Skill, string> = { READING: "Reading", LISTENING: "Listening", WRITING: "Writing", SPEAKING: "Speaking" };

export const BOOKING_LABELS: Record<BookingStatus, string> = {
  PENDING_PAYMENT: "Chờ thanh toán",
  CONFIRMED: "Đã xác nhận",
  CANCELLED: "Đã huỷ",
  EXPIRED: "Hết hạn giữ chỗ",
  COMPLETED: "Đã học",
};

export const DISPUTE_REASON_LABELS: Record<DisputeReason, string> = {
  TUTOR_NO_SHOW: "Tutor không đến",
  LESSON_CUT_SHORT: "Buổi học bị cắt ngắn",
  NOT_AS_DESCRIBED: "Không đúng như mô tả",
  OTHER: "Vấn đề khác",
};

export const DISPUTE_STATUS_LABELS: Record<DisputeInfo["status"], string> = { OPEN: "Đang xem xét", REFUNDED: "Đã hoàn tiền", REJECTED: "Đã xem xét, không hoàn tiền" };

/** Hours after a lesson in which a problem can be reported (the server's PAY-02 window, as the website says it). */
export const REPORT_WINDOW_HOURS = 24;

const id = (value: string) => encodeURIComponent(value);

export function tutorAvatarUri(person: { avatarUrl: string | null }): string | null {
  return person.avatarUrl ? `${API_BASE_URL}${person.avatarUrl}` : null;
}

export function formatVnd(value: number): string {
  return `${value.toLocaleString("vi-VN")}đ`;
}

type TutorPage = { page: number; pageSize: number; total: number; items: TutorCard[] };

const tutorsPage = (skill: Skill | undefined, page: number): Promise<ApiResult<TutorPage>> => {
  const params = [skill ? `skill=${skill}` : "", page > 1 ? `page=${page}` : ""].filter(Boolean).join("&");
  return api(`/tutors${params ? `?${params}` : ""}`);
};

/** The directory is paged by number (24 a page): read every page so the learner browses all tutors. */
export async function listTutors(skill?: Skill): Promise<ApiResult<TutorPage>> {
  const first = await tutorsPage(skill, 1);
  if (!first.ok) return first;
  const items = [...first.data.items];
  for (let page = 2; items.length < first.data.total && page <= 50; page += 1) {
    const next = await tutorsPage(skill, page);
    if (!next.ok) return next;
    if (next.data.items.length === 0) break;
    items.push(...next.data.items);
  }
  // Defensive: a tutor appearing on two pages (list changed mid-read) shows once.
  const unique = [...new Map(items.map((item) => [item.id, item])).values()];
  return { ...first, data: { ...first.data, items: unique } };
}
export const getTutor = (profileId: string): Promise<ApiResult<TutorCard & { bio: string }>> => api(`/tutors/${id(profileId)}`);
export const tutorReviews = (profileId: string): Promise<ApiResult<TutorReviews>> => api(`/tutors/${id(profileId)}/reviews`);
export const getSlots = (profileId: string): Promise<ApiResult<OpenSlots>> => api(`/tutors/${id(profileId)}/slots`);
export const bookSlot = (profileId: string, startsAt: string, note?: string): Promise<ApiResult<BookResult>> => api(`/tutors/${id(profileId)}/bookings`, { body: note ? { startsAt, note } : { startsAt } });
export const myBookings = (): Promise<ApiResult<LearnerBooking[]>> => api("/bookings/mine");
export const cancelBooking = (bookingId: string): Promise<ApiResult<{ status: string; refund: "FULL" | "NONE"; refundManual?: boolean }>> => api(`/bookings/${id(bookingId)}/cancel`, { body: {} });
export const reviewLesson = (bookingId: string, rating: number, comment?: string): Promise<ApiResult<{ id: string }>> => api(`/bookings/${id(bookingId)}/review`, { body: comment ? { rating, comment } : { rating } });
export const reportLesson = (bookingId: string, reason: DisputeReason, details?: string): Promise<ApiResult<{ id: string; status: string }>> => api(`/bookings/${id(bookingId)}/dispute`, { body: details ? { reason, details } : { reason } });
export const completeTestPayment = (reference: string, outcome: "PAID" | "FAILED"): Promise<ApiResult<{ status: string; bookingId: string | null }>> => api("/payments/test/complete", { body: { reference, outcome } });

/** The `ref` of a checkout address (the mock provider puts the payment reference there). */
export function paymentReferenceOf(redirectUrl: string): string | null {
  const match = /[?&]ref=([^&#]+)/.exec(redirectUrl);
  return match ? decodeURIComponent(match[1]) : null;
}

// ---- times, in the viewer's own time zone ----------------------------------------

export const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

export function dayLabel(iso: string): string {
  const text = new Intl.DateTimeFormat("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" }).format(new Date(iso));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const timeLabel = (iso: string) => new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** "Thứ 3, 28/10 · 14:00". */
export function lessonTime(iso: string): string {
  const day = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit" }).format(new Date(iso));
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} · ${timeLabel(iso)}`;
}

// ---- errors, in words ---------------------------------------------------------------

const CONTACT_KINDS: Record<string, string> = { phone: "số điện thoại", email: "email", link: "đường link", handle: "Zalo, Telegram hay ứng dụng nhắn tin khác" };

/** The CONTACT_INFO refusal (422): what was found, and why it is not allowed. */
export function contactInfoText(details?: Record<string, unknown>): string {
  const kind = typeof details?.kind === "string" ? CONTACT_KINDS[details.kind] : undefined;
  return `Không ghi ${kind ?? "thông tin liên hệ"} ở đây: học và thanh toán qua IELTS Water để bạn được bảo vệ (hoàn tiền, báo cáo sự cố).`;
}

export function networkOrGeneric(failure: ApiFailure, fallback: string): string {
  return failure.kind === "network" ? "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại." : fallback;
}

export function bookingErrorText(failure: ApiFailure): string {
  if (failure.kind === "network") return networkOrGeneric(failure, "");
  switch (failure.code) {
    case "SLOT_TAKEN":
    case "SLOT_UNAVAILABLE":
      return "Giờ này vừa có người đặt. Hãy chọn giờ khác.";
    case "CONTACT_INFO":
      return contactInfoText(failure.details);
    case "PAYMENTS_UNAVAILABLE":
      return "Thanh toán chưa sẵn sàng.";
    case "OWN_PROFILE":
      return "Bạn không thể đặt lịch với chính mình.";
    case "NO_PRICE":
      return "Tutor này chưa đặt học phí.";
    default:
      return failure.status === 401 ? "Hãy đăng nhập để đặt lịch." : "Chưa đặt được lịch. Hãy thử lại.";
  }
}

export function reviewErrorText(failure: ApiFailure): string {
  if (failure.kind === "network") return networkOrGeneric(failure, "");
  switch (failure.code) {
    case "CONTACT_INFO":
      return contactInfoText(failure.details);
    case "ALREADY_REVIEWED":
      return "Buổi học này đã được đánh giá.";
    case "TOO_LATE":
      return "Đã quá thời hạn đánh giá buổi học này.";
    case "NOT_COMPLETED":
      return "Chỉ đánh giá được buổi học đã diễn ra.";
    default:
      return "Chưa gửi được. Hãy thử lại.";
  }
}

export function reportErrorText(failure: ApiFailure): string {
  if (failure.kind === "network") return networkOrGeneric(failure, "");
  switch (failure.code) {
    case "ALREADY_REPORTED":
      return "Buổi học này đã được báo cáo.";
    case "OUTSIDE_WINDOW":
    case "NOT_DISPUTABLE":
      return `Chỉ báo cáo được trong ${REPORT_WINDOW_HOURS} giờ sau buổi học.`;
    case "CONTACT_INFO":
      return contactInfoText(failure.details);
    default:
      return "Chưa gửi được. Hãy thử lại.";
  }
}

export function paymentErrorText(failure: ApiFailure): string {
  if (failure.kind === "network") return networkOrGeneric(failure, "");
  if (failure.code === "NOT_TEST_MODE" || failure.code === "UNKNOWN_PROVIDER") return "Máy chủ này không dùng cổng thanh toán mô phỏng.";
  if (failure.code === "ORDER_NOT_FOUND") return "Không tìm thấy đơn thanh toán này.";
  return "Chưa hoàn tất được. Hãy thử lại.";
}
