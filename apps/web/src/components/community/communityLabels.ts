import type { PostType, ReportReason, WritablePostType } from "../../lib/api/communityClient";

/** SOC-01 — the community's words, in Vietnamese; IELTS terms stay English. */

export const POST_TYPE_LABELS: Record<PostType, string> = {
  STATUS: "Cập nhật",
  BLOG: "Bài viết",
  JOURNAL: "Nhật ký học",
  QUESTION: "Câu hỏi",
  RESOURCE: "Tài liệu",
  EXPERIENCE: "Kinh nghiệm thi",
  ACHIEVEMENT: "Thành tích",
};

export const WRITABLE_TYPES: WritablePostType[] = ["STATUS", "QUESTION", "BLOG", "JOURNAL", "RESOURCE", "EXPERIENCE"];

export const TYPE_HINTS: Record<WritablePostType, string> = {
  STATUS: "Một dòng chia sẻ nhanh hôm nay bạn học gì.",
  QUESTION: "Hỏi cộng đồng về một câu, một dạng bài hay một mẹo.",
  BLOG: "Bài viết dài có tiêu đề — chia sẻ phương pháp, phân tích.",
  JOURNAL: "Ghi lại quá trình học; có thể để riêng tư chỉ mình bạn xem.",
  RESOURCE: "Giới thiệu một tài liệu, nguồn học hữu ích (ghi rõ nguồn).",
  EXPERIENCE: "Kể lại kinh nghiệm đi thi thật.",
};

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  SPAM: "Spam hoặc quảng cáo",
  HARASSMENT: "Quấy rối, xúc phạm",
  MISINFORMATION: "Thông tin sai lệch",
  INAPPROPRIATE: "Nội dung không phù hợp",
  COPYRIGHT: "Vi phạm bản quyền",
  OTHER: "Lý do khác",
};

export const SORT_LABELS = { new: "Mới nhất", top: "Nổi bật", active: "Sôi nổi" } as const;
