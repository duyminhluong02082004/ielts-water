/**
 * Pure rendering — no I/O, no provider. `MessagingService` calls these and
 * hands the result to `EmailProvider.send()`.
 *
 * `displayName` comes from ACC-02 (learner-chosen, up to 100 characters, no
 * HTML sanitisation on the way in) and lands here as raw HTML for the first
 * time — everywhere else it is either JSON or rendered by React, which
 * escapes it automatically. A hand-built HTML string does not, so every
 * interpolated value is escaped explicitly rather than trusted.
 */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type EmailTemplateContent = {
  subject: string;
  html: string;
  text: string;
};

function greeting(displayName: string | null): string {
  return displayName && displayName.trim().length > 0 ? displayName.trim() : "bạn";
}

function wrapHtml(bodyHtml: string): string {
  return `<!doctype html>
<html lang="vi">
  <body style="font-family: sans-serif; line-height: 1.5; color: #1a1a1a;">
    ${bodyHtml}
    <p style="color: #6b7280; font-size: 13px; margin-top: 24px;">— IELTS Water</p>
  </body>
</html>`;
}

/** The code, large and spaced so it is easy to read and type on a phone. */
function codeBlock(code: string): string {
  const safe = escapeHtml(code);
  return `<p style="margin: 20px 0;"><span style="display: inline-block; padding: 12px 20px; border-radius: 12px; background: #ecfeff; border: 1px solid #bae6fd; color: #0e7490; font-size: 30px; font-weight: 800; letter-spacing: 8px; font-family: monospace;">${safe}</span></p>`;
}

export type VerificationEmailParams = {
  displayName: string | null;
  code: string;
  expiresInMinutes: number;
};

export function renderVerificationEmail(params: VerificationEmailParams): EmailTemplateContent {
  const name = escapeHtml(greeting(params.displayName));

  return {
    subject: `${params.code} là mã xác thực IELTS Water của bạn`,
    html: wrapHtml(`
      <p>Chào ${name},</p>
      <p>Đây là mã xác thực email cho tài khoản IELTS Water của bạn:</p>
      ${codeBlock(params.code)}
      <p>Mã có hiệu lực trong ${params.expiresInMinutes} phút. Đừng chia sẻ mã này với ai. Nếu bạn không tạo tài khoản này, hãy bỏ qua email.</p>
    `),
    text: `Chào ${greeting(params.displayName)},

Mã xác thực email IELTS Water của bạn: ${params.code}

Mã có hiệu lực trong ${params.expiresInMinutes} phút. Đừng chia sẻ mã này với ai. Nếu bạn không tạo tài khoản này, hãy bỏ qua email.

— IELTS Water`,
  };
}

export type PasswordResetEmailParams = {
  displayName: string | null;
  code: string;
  expiresInMinutes: number;
};

export function renderPasswordResetEmail(params: PasswordResetEmailParams): EmailTemplateContent {
  const name = escapeHtml(greeting(params.displayName));

  return {
    subject: `${params.code} là mã đặt lại mật khẩu IELTS Water`,
    html: wrapHtml(`
      <p>Chào ${name},</p>
      <p>Có người (hy vọng là bạn) yêu cầu đặt lại mật khẩu cho tài khoản IELTS Water. Nhập mã dưới đây để đặt mật khẩu mới:</p>
      ${codeBlock(params.code)}
      <p>Mã có hiệu lực trong ${params.expiresInMinutes} phút và chỉ dùng được một lần. Nếu bạn không yêu cầu việc này, hãy bỏ qua email — mật khẩu hiện tại của bạn không đổi.</p>
    `),
    text: `Chào ${greeting(params.displayName)},

Mã đặt lại mật khẩu IELTS Water của bạn: ${params.code}

Mã có hiệu lực trong ${params.expiresInMinutes} phút và chỉ dùng được một lần. Nếu bạn không yêu cầu việc này, hãy bỏ qua email — mật khẩu hiện tại của bạn không đổi.

— IELTS Water`,
  };
}

// ---- ADM-01: account moderation notices -----------------------------------

export type ModerationEmailKind = "reported" | "suspended" | "suspension_reminder" | "banned" | "lifted" | "appeal_approved" | "appeal_rejected";

export type ModerationEmailParams = {
  displayName: string | null;
  kind: ModerationEmailKind;
  /** The admin's reason (suspension, ban, appeal decision). Never anything about who reported. */
  reason?: string | null;
  /** The appeal deadline, already formatted for Vietnam time. */
  deadline?: string | null;
  appealUrl: string;
  contactEmail?: string | null;
};

export function renderModerationEmail(params: ModerationEmailParams): EmailTemplateContent {
  const name = greeting(params.displayName);
  const reason = params.reason?.trim() || null;
  const contact = params.contactEmail ? `Bạn cũng có thể viết thư cho chúng tôi tại ${params.contactEmail}.` : "";

  const copy: Record<ModerationEmailKind, { subject: string; lines: string[] }> = {
    reported: {
      subject: "Tài khoản của bạn vừa bị báo cáo",
      lines: [
        "Tài khoản của bạn vừa bị báo cáo vi phạm quy tắc cộng đồng. Đội ngũ quản trị sẽ xem xét báo cáo này một cách công bằng; bạn chưa cần làm gì lúc này.",
        "Vì lý do an toàn, chúng tôi không tiết lộ ai đã gửi báo cáo.",
      ],
    },
    suspended: {
      subject: "Tài khoản IELTS Water của bạn đã bị khoá",
      lines: [
        "Tài khoản của bạn đã bị khoá tạm thời và bạn đã được đăng xuất khỏi mọi thiết bị.",
        ...(reason ? [`Lý do: ${reason}`] : []),
        `Bạn có thể khiếu nại và gửi bằng chứng tại ${params.appealUrl}. Hạn khiếu nại là ${params.deadline ?? "30 ngày kể từ hôm nay"}: nếu không có khiếu nại hay liên hệ nào trước hạn này, tài khoản sẽ bị khoá vĩnh viễn.`,
        contact,
      ],
    },
    suspension_reminder: {
      subject: "Còn 7 ngày để khiếu nại việc khoá tài khoản",
      lines: [
        `Tài khoản của bạn đang bị khoá và hạn khiếu nại là ${params.deadline ?? "7 ngày nữa"}. Nếu không có khiếu nại hay liên hệ trước hạn, tài khoản sẽ bị khoá vĩnh viễn.`,
        `Gửi khiếu nại và bằng chứng tại ${params.appealUrl}.`,
        contact,
      ],
    },
    banned: {
      subject: "Tài khoản IELTS Water của bạn đã bị khoá vĩnh viễn",
      lines: [
        "Tài khoản của bạn đã bị khoá vĩnh viễn. Dữ liệu của bạn vẫn được giữ lại, nhưng bạn không thể đăng nhập nữa và biểu mẫu khiếu nại trên website đã đóng.",
        ...(reason ? [`Lý do: ${reason}`] : []),
        contact || "Nếu bạn cho rằng đây là nhầm lẫn, hãy liên hệ đội ngũ quản trị.",
      ],
    },
    lifted: {
      subject: "Tài khoản IELTS Water của bạn đã được mở khoá",
      lines: ["Tài khoản của bạn đã được mở khoá. Bạn có thể đăng nhập lại như bình thường.", ...(reason ? [`Ghi chú: ${reason}`] : [])],
    },
    appeal_approved: {
      subject: "Khiếu nại của bạn đã được chấp nhận",
      lines: ["Chúng tôi đã xem xét khiếu nại của bạn và mở khoá tài khoản. Bạn có thể đăng nhập lại.", ...(reason ? [`Ghi chú: ${reason}`] : [])],
    },
    appeal_rejected: {
      subject: "Khiếu nại của bạn chưa được chấp nhận",
      lines: [
        "Chúng tôi đã xem xét khiếu nại của bạn nhưng chưa thể mở khoá tài khoản.",
        ...(reason ? [`Lý do: ${reason}`] : []),
        "Tài khoản vẫn đang bị khoá; quản trị viên sẽ quyết định bước tiếp theo.",
        contact,
      ],
    },
  };

  const { subject, lines } = copy[params.kind];
  const kept = lines.filter((line) => line.length > 0);
  return {
    subject,
    html: wrapHtml(`<p>Chào ${escapeHtml(name)},</p>${kept.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}`),
    text: `Chào ${name},\n\n${kept.join("\n\n")}\n\n— IELTS Water`,
  };
}
