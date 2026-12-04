import type { AiType, Role, Skill, UserStatus } from "../../lib/api/adminClient";

export const ROLE_LABELS: Record<Role, string> = { LEARNER: "Học viên", TEACHER: "Giáo viên", MODERATOR: "Kiểm duyệt viên", ADMIN: "Quản trị viên" };
export const STATUS_LABELS: Record<UserStatus, string> = { ACTIVE: "Đang hoạt động", SUSPENDED: "Đang bị khoá", BANNED: "Khoá vĩnh viễn", DEACTIVATED: "Tự tạm ngưng" };
export const SKILL_LABELS: Record<Skill, string> = { READING: "Reading", LISTENING: "Listening", WRITING: "Writing", SPEAKING: "Speaking" };
export const AI_LABELS: Record<AiType, string> = {
  EXPLANATION: "Giải thích đáp án",
  PARAPHRASE_MAP: "Bản đồ paraphrase",
  WRITING_ASSESSMENT: "Chấm Writing",
  WRITING_UPGRADE: "Nâng cấp câu Writing",
  SPEAKING_ASSESSMENT: "Chấm Speaking",
  TUTOR_CHAT: "Chat với AI tutor",
};
export const REPORT_STATUS_LABELS: Record<string, string> = { PENDING: "Đang chờ", REVIEWING: "Chờ admin", RESOLVED: "Đã xử lý", DISMISSED: "Đã bỏ qua" };
export const APPEAL_STATUS_LABELS: Record<string, string> = { PENDING: "Đang chờ", APPROVED: "Đã chấp nhận", REJECTED: "Đã từ chối" };
export const EVIDENCE_REF_LABELS: Record<string, string> = { POST: "Bài viết", COMMENT: "Bình luận", BOOKING: "Buổi học" };

export function statusBadgeClass(status: UserStatus, styles: Record<string, string>): string {
  if (status === "BANNED" || status === "SUSPENDED") return `${styles.badge} ${styles.badgeBad}`;
  if (status === "DEACTIVATED") return `${styles.badge} ${styles.badgeWarn}`;
  return `${styles.badge} ${styles.badgeOk}`;
}

export const formatDate = (iso: string | null | undefined): string => {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
};

export const formatDay = (iso: string | null | undefined): string => {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
};

export const formatVnd = (amount: number): string => `${amount.toLocaleString("vi-VN")}đ`;

/** The API's English error codes, said in Vietnamese for the admin. */
export function adminError(code: string | undefined): string {
  switch (code) {
    case "CANNOT_CHANGE_OWN_ROLE":
      return "Bạn không thể tự đổi vai trò của mình.";
    case "LAST_ADMIN":
      return "Không thể hạ vai trò của quản trị viên cuối cùng.";
    case "ROLE_UNCHANGED":
      return "Người này đã có vai trò đó.";
    case "USER_SUSPENDED":
      return "Tài khoản đang bị khoá không thể làm quản trị viên.";
    case "CANNOT_SUSPEND_SELF":
      return "Bạn không thể tự khoá tài khoản của mình.";
    case "CANNOT_SUSPEND_ADMIN":
      return "Không thể khoá quản trị viên. Hãy đổi vai trò của họ trước.";
    case "ALREADY_SUSPENDED":
      return "Tài khoản này đã bị khoá.";
    case "NOT_SUSPENDED":
      return "Tài khoản này không ở trạng thái bị khoá.";
    case "ALREADY_BANNED":
      return "Tài khoản này đã bị khoá vĩnh viễn.";
    case "ALREADY_CONTACTED":
      return "Đã đánh dấu liên hệ rồi.";
    case "APPEAL_DECIDED":
      return "Khiếu nại này đã được xử lý.";
    case "CONTENT_NOT_FOUND":
      return "Không tìm thấy nội dung này (có thể đã bị xoá).";
    case "ARCHIVE_NOT_SUPPORTED":
      return "Loại nội dung này chưa hỗ trợ lưu trữ. Hãy dùng \"Ẩn\".";
    case "DRAFT_CANNOT_ARCHIVE":
      return "Bản nháp chưa từng được phát hành nên không thể lưu trữ.";
    case "CONTENT_CONFLICT":
      return "Nội dung vừa được người khác thay đổi. Hãy tải lại rồi thử lại.";
    case "INSUFFICIENT_ROLE":
      return "Bạn không có quyền thực hiện thao tác này.";
    default:
      return "Chưa thực hiện được. Hãy thử lại.";
  }
}
