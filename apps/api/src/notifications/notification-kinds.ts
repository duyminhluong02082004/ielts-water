/**
 * NOTIF-02 — every kind of notification, and the one place its words are
 * written. NOTIF-01 §3: a notification renders from one definition in every
 * channel, so the sender stores facts (the payload) and this file turns them
 * into what the learner reads. Each kind traces to something that happened
 * (NOTIF-01 §5) — none is generated from an absence.
 */

export type NotificationKind =
  | "writing.assessed"
  | "speaking.assessed"
  | "listening.explained"
  | "reading.explained"
  | "security.password-changed"
  | "security.new-sign-in"
  | "vocabulary.due"
  | "community.comment"
  | "community.reply"
  | "tutor.reviewed"
  | "booking.confirmed"
  | "booking.cancelled"
  | "booking.meeting_link"
  | "payment.refunded"
  | "payment.manual_refund"
  | "payment.refund_sent"
  | "premium.activated"
  | "payment.unapplied"
  | "dispute.opened"
  | "dispute.resolved"
  | "tutor.reviewed_by_learner"
  | "moderation.reported"
  | "moderation.suspended"
  | "moderation.suspension_reminder"
  | "moderation.banned"
  | "moderation.lifted"
  | "moderation.appeal_decided";

export type NotificationIcon = "writing" | "speaking" | "listening" | "reading" | "security" | "vocabulary" | "community";

export type RenderedNotification = { title: string; body: string; href: string | null; icon: NotificationIcon };

type Payload = Record<string, unknown>;

const text = (payload: Payload, key: string, fallback = ""): string => (typeof payload[key] === "string" ? (payload[key] as string) : fallback);
const num = (payload: Payload, key: string): number | null => (typeof payload[key] === "number" && Number.isFinite(payload[key]) ? (payload[key] as number) : null);
const seg = (value: string) => encodeURIComponent(value);

/** "14:00, Thứ 3 28/10" in Vietnam time — where nearly every learner is. */
function lessonTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", weekday: "short", day: "2-digit", month: "2-digit" }).format(date);
}

export function renderNotification(kind: string, payload: Payload): RenderedNotification {
  switch (kind as NotificationKind) {
    case "writing.assessed": {
      const band = num(payload, "band");
      return {
        icon: "writing",
        title: "Bài Writing đã chấm xong",
        body: `${text(payload, "taskTitle", "Bài viết của bạn")}${band !== null ? ` — Band ước tính ${band.toFixed(1)}` : ""}`,
        href: `/writing/${seg(text(payload, "taskSlug"))}/submissions/${seg(text(payload, "attemptId"))}`,
      };
    }
    case "speaking.assessed":
      return {
        icon: "speaking",
        title: "Nhận xét Speaking đã sẵn sàng",
        body: text(payload, "title", "Phiên luyện Speaking của bạn"),
        href: `/speaking/sessions/${seg(text(payload, "attemptId"))}`,
      };
    case "listening.explained":
    case "reading.explained": {
      const count = num(payload, "count") ?? 1;
      const listening = kind === "listening.explained";
      return {
        icon: listening ? "listening" : "reading",
        title: "Giải thích AI đã sẵn sàng",
        body: `${count} câu trong bài ${text(payload, "title", listening ? "Listening" : "Reading")}`,
        href: listening
          ? `/listening/${seg(text(payload, "testSlug"))}/attempts/${seg(text(payload, "attemptId"))}`
          : `/reading/${seg(text(payload, "lessonSlug"))}/attempts/${seg(text(payload, "clientRef"))}`,
      };
    }
    case "security.password-changed":
      return {
        icon: "security",
        title: "Mật khẩu của bạn vừa được đổi",
        body: "Nếu không phải bạn, hãy đặt lại mật khẩu ngay.",
        href: "/settings#security",
      };
    case "security.new-sign-in":
      return {
        icon: "security",
        title: "Đăng nhập mới vào tài khoản",
        body: `${text(payload, "device", "Một thiết bị mới")}. Nếu không phải bạn, hãy đổi mật khẩu.`,
        href: "/settings#sessions",
      };
    case "vocabulary.due": {
      const count = num(payload, "count") ?? 0;
      return {
        icon: "vocabulary",
        title: `Có ${count} từ vựng đến hạn ôn`,
        body: "Ôn vài phút hôm nay để nhớ lâu hơn.",
        href: "/vocabulary",
      };
    }
    case "community.comment": {
      // Grouped per post: one notification that grows while it is unread.
      const count = num(payload, "count") ?? 1;
      return {
        icon: "community",
        title: count > 1 ? `${count} bình luận mới trong bài của bạn` : `${text(payload, "actorName", "Ai đó")} đã bình luận bài của bạn`,
        body: text(payload, "postTitle", "Bài viết của bạn"),
        href: `/community/posts/${seg(text(payload, "postId"))}`,
      };
    }
    case "community.reply":
      return {
        icon: "community",
        title: `${text(payload, "actorName", "Ai đó")} đã trả lời bình luận của bạn`,
        body: text(payload, "excerpt"),
        href: `/community/posts/${seg(text(payload, "postId"))}`,
      };
    case "tutor.reviewed": {
      const decision = text(payload, "decision");
      const titles: Record<string, string> = {
        APPROVE: "Hồ sơ tutor của bạn đã được duyệt",
        REQUEST_CHANGES: "Hồ sơ tutor cần bổ sung",
        REJECT: "Hồ sơ tutor chưa được duyệt",
        SUSPEND: "Hồ sơ tutor của bạn tạm bị ẩn",
        REINSTATE: "Hồ sơ tutor của bạn đã hiển thị lại",
      };
      return { icon: "community", title: titles[decision] ?? "Cập nhật hồ sơ tutor", body: text(payload, "note"), href: "/tutors/apply" };
    }
    case "booking.confirmed": {
      const when = lessonTime(text(payload, "startsAt"));
      return text(payload, "role") === "TUTOR"
        ? { icon: "community", title: "Bạn có buổi học mới", body: when, href: "/tutors/dashboard" }
        : { icon: "community", title: "Đã đặt lịch học thành công", body: payload.hasMeetingLink === true ? `${when} · link buổi học có trong mục Buổi học của tôi` : when, href: "/bookings" };
    }
    case "booking.meeting_link":
      return { icon: "community", title: "Gia sư đã cập nhật link buổi học", body: `${lessonTime(text(payload, "startsAt"))} · mở mục Buổi học của tôi để vào học`, href: "/bookings" };
    case "booking.cancelled":
      return {
        icon: "community",
        title: "Một buổi học đã bị huỷ",
        body: `${lessonTime(text(payload, "startsAt"))}${payload.refunded === true ? (payload.manual === true ? (text(payload, "by") === "LEARNER" ? " · học viên sẽ được hoàn tiền" : " · sẽ được hoàn tiền") : " · đã hoàn tiền") : ""}`,
        href: text(payload, "by") === "LEARNER" ? "/tutors/dashboard" : "/bookings",
      };
    case "dispute.opened":
      return { icon: "community", title: "Học viên báo cáo sự cố với một buổi học", body: `${lessonTime(text(payload, "startsAt"))} · khoản thu của buổi này được giữ lại tới khi xử lý xong`, href: "/tutors/dashboard" };
    case "dispute.resolved": {
      const refunded = text(payload, "decision") === "REFUND";
      const tutor = text(payload, "role") === "TUTOR";
      // PAY-07: a bank transfer is only owed until an admin sends it back by hand; say so, and say when it is done (payment.refund_sent).
      const manual = refunded && !tutor && payload.manual === true;
      const note = text(payload, "note");
      return {
        icon: "community",
        title: refunded ? (tutor ? "Khiếu nại được chấp nhận: học viên được hoàn tiền" : manual ? "Khiếu nại được chấp nhận: bạn sẽ được hoàn tiền" : "Khiếu nại được chấp nhận: bạn đã được hoàn tiền") : "Khiếu nại đã được xem xét",
        body: manual ? `Quản trị viên sẽ chuyển khoản hoàn lại vào tài khoản bạn đã dùng để thanh toán và báo cho bạn khi xong.${note ? ` Ghi chú: ${note}` : ""}` : note,
        href: tutor ? "/tutors/dashboard" : "/bookings",
      };
    }
    case "tutor.reviewed_by_learner":
      return { icon: "community", title: `Bạn nhận được đánh giá mới ${"★".repeat(Math.max(1, Math.min(5, num(payload, "rating") ?? 5)))}`, body: "Một học viên vừa đánh giá buổi học với bạn.", href: `/tutors/${seg(text(payload, "profileId"))}` };
    // PREM-01: Premium is granted only for a payment that arrived while the link was still valid.
    case "premium.activated": {
      const until = text(payload, "premiumUntil");
      const date = until && !Number.isNaN(new Date(until).getTime()) ? new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(until)) : "";
      return { icon: "community", title: "Premium đã được kích hoạt", body: date ? `Bạn có thể dùng đầy đủ các tính năng AI đến hết ngày ${date}.` : "Bạn có thể dùng đầy đủ các tính năng AI.", href: "/premium" };
    }
    case "payment.refunded":
      if (text(payload, "product") === "PREMIUM") {
        return {
          icon: "community",
          title: payload.manual === true ? "Khoản chuyển khoản Premium sẽ được hoàn lại" : "Bạn đã được hoàn tiền Premium",
          body: payload.manual === true ? "Khoản chuyển khoản đến sau khi liên kết thanh toán đã hết hạn nên Premium không được kích hoạt. Quản trị viên sẽ hoàn lại tiền thủ công vào tài khoản đã chuyển." : "Khoản chuyển khoản đến sau khi liên kết thanh toán đã hết hạn nên Premium không được kích hoạt. Khoản tiền đã được hoàn lại cho bạn.",
          href: "/premium",
        };
      }
      return {
        icon: "community",
        title: payload.manual === true ? "Khoản chuyển khoản sẽ được hoàn lại" : "Bạn đã được hoàn tiền",
        body: payload.manual === true ? "Khoản chuyển khoản đến sau khi hết thời gian giữ chỗ. Quản trị viên sẽ hoàn lại tiền thủ công vào tài khoản đã chuyển." : "Khoản thanh toán đến sau khi hết thời gian giữ chỗ nên đã được hoàn lại.",
        href: "/bookings",
      };
    case "payment.unapplied": {
      const amount = num(payload, "amountVnd");
      const money = amount ? `${amount.toLocaleString("vi-VN")}đ` : "Một khoản";
      return text(payload, "role") === "LEARNER"
        ? { icon: "community", title: "Khoản chuyển khoản của bạn chưa được ghi nhận", body: `${money} đã đến nhưng chưa khớp với đơn nào. Quản trị viên sẽ kiểm tra và hoàn tiền thủ công nếu cần.`, href: "/bookings" }
        : text(payload, "reason") === "LATE_REFUND_PENDING"
          ? { icon: "community", title: "Một khoản hoàn tiền chưa thực hiện được", body: "Hệ thống sẽ thử lại; kiểm tra các đơn đang chờ hoàn tiền.", href: "/admin/payments" }
          : { icon: "community", title: "Có khoản chuyển khoản cần xử lý", body: `${money} đã đến nhưng không áp dụng được cho đơn nào.`, href: "/admin/payments" };
    }
    case "payment.refund_sent": {
      const amount = num(payload, "amountVnd");
      const when = lessonTime(text(payload, "startsAt"));
      return {
        icon: "community",
        title: when ? `Đã hoàn tiền buổi học ${when}` : "Đã hoàn tiền buổi học",
        body: `Quản trị viên đã chuyển khoản hoàn lại${amount ? ` ${amount.toLocaleString("vi-VN")}đ` : ""} vào tài khoản bạn đã dùng để thanh toán. Nếu sau 2 ngày làm việc bạn vẫn chưa nhận được, hãy báo cho quản trị viên.`,
        href: "/bookings",
      };
    }
    case "payment.manual_refund":
      return { icon: "community", title: "Cần hoàn tiền thủ công", body: `Một khoản chuyển khoản ${num(payload, "amountVnd")?.toLocaleString("vi-VN") ?? ""}đ cần được hoàn lại cho người học.`, href: "/admin/payments" };
    // ADM-01. Never names or hints at who reported: the payload does not carry it.
    case "moderation.reported":
      return { icon: "security", title: "Tài khoản của bạn vừa bị báo cáo vi phạm", body: "Báo cáo sẽ được đội ngũ quản trị xem xét. Bạn chưa cần làm gì lúc này.", href: null };
    case "moderation.suspended":
      return {
        icon: "security",
        title: "Tài khoản của bạn đã bị khoá",
        body: `${text(payload, "reason") ? `Lý do: ${text(payload, "reason")}. ` : ""}Bạn có thể khiếu nại trước ${text(payload, "deadline", "hạn 30 ngày")}; sau hạn này tài khoản sẽ bị khoá vĩnh viễn.`,
        href: "/appeal",
      };
    case "moderation.suspension_reminder":
      return { icon: "security", title: "Còn 7 ngày để khiếu nại", body: `Hạn khiếu nại là ${text(payload, "deadline", "7 ngày nữa")}. Sau hạn này tài khoản sẽ bị khoá vĩnh viễn.`, href: "/appeal" };
    case "moderation.banned":
      return { icon: "security", title: "Tài khoản của bạn đã bị khoá vĩnh viễn", body: text(payload, "reason"), href: null };
    case "moderation.lifted":
      return { icon: "security", title: "Tài khoản của bạn đã được mở khoá", body: text(payload, "reason", "Bạn có thể sử dụng tài khoản như bình thường."), href: "/" };
    case "moderation.appeal_decided":
      return payload.approved === true
        ? { icon: "security", title: "Khiếu nại của bạn đã được chấp nhận", body: text(payload, "reason", "Tài khoản đã được mở khoá."), href: "/" }
        : { icon: "security", title: "Khiếu nại của bạn chưa được chấp nhận", body: text(payload, "reason"), href: null };
    default:
      return { icon: "security", title: "Thông báo", body: "", href: null };
  }
}

/** The reminder kinds a learner can turn on (NOTIF-01 §4: off until asked for). */
export const OPT_IN_KINDS = ["vocabulary.due"] as const;
