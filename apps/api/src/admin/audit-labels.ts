/**
 * ADM-01 — Vietnamese wording for the audit feed. The API sends the raw
 * action key too; a key nobody has labelled yet is shown as-is rather than
 * hidden, so a new audited action is never invisible.
 */
const LABELS: Record<string, string> = {
  "user.role_changed": "Đổi vai trò người dùng",
  "user.suspended": "Khoá tài khoản",
  "user.unsuspended": "Mở khoá tài khoản",
  "user.auto_suspended": "Hệ thống tự động khoá tài khoản (nhiều báo cáo)",
  "user.suspension_confirmed": "Xác nhận khoá tự động",
  "user.auto_lock_skipped_staff": "Báo cáo vượt ngưỡng nhưng là tài khoản quản trị: cần admin xem",
  "user.suspension_contacted": "Đã liên hệ người bị khoá qua email",
  "user.banned": "Khoá vĩnh viễn tài khoản",
  "user.auto_banned": "Hệ thống khoá vĩnh viễn (quá 30 ngày không khiếu nại)",
  "user.ban_lifted": "Gỡ khoá vĩnh viễn",
  "appeal.submitted": "Người dùng gửi khiếu nại tài khoản",
  "appeal.approved": "Chấp nhận khiếu nại tài khoản",
  "appeal.rejected": "Từ chối khiếu nại tài khoản",
  "appeal.evidence.view": "Xem bằng chứng khiếu nại",
  "report.evidence.view": "Xem bằng chứng báo cáo",
  "tutor.approve": "Duyệt hồ sơ gia sư",
  "tutor.reject": "Từ chối hồ sơ gia sư",
  "tutor.request_changes": "Yêu cầu gia sư chỉnh sửa hồ sơ",
  "tutor.suspend": "Tạm ngưng gia sư",
  "tutor.reinstate": "Khôi phục gia sư",
  "tutor.document.view": "Xem giấy tờ của gia sư",
  "community.hide": "Ẩn nội dung cộng đồng",
  "community.restore": "Khôi phục nội dung cộng đồng",
  "community.dismiss": "Bỏ qua báo cáo",
  "community.escalate": "Chuyển báo cáo lên quản trị viên",
  "community.suspend": "Khoá tài khoản từ báo cáo",
  "community.user_report": "Báo cáo người dùng",
  "content.published": "Hiển thị nội dung cho học viên",
  "content.hidden": "Ẩn nội dung khỏi học viên",
  "content.archived": "Lưu trữ nội dung",
  "dispute.refund": "Giải quyết khiếu nại: hoàn tiền",
  "dispute.reject": "Giải quyết khiếu nại: từ chối",
  "payment.manual_refund_done": "Đã hoàn tiền thủ công",
  "payment.unapplied_resolved": "Xử lý khoản tiền chưa khớp đơn",
};

export function auditLabel(action: string): string {
  return LABELS[action] ?? action;
}

export const AUDIT_TARGET_LABELS: Record<string, string> = {
  USER: "Người dùng",
  POST: "Bài viết",
  COMMENT: "Bình luận",
  TUTOR_PROFILE: "Hồ sơ gia sư",
  DISPUTE: "Khiếu nại",
  ORDER: "Đơn hàng",
  REPORT: "Báo cáo",
  PAYMENT_EVENT: "Giao dịch",
  CONTENT: "Nội dung",
};
