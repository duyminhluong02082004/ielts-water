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

export type VerificationEmailParams = {
  displayName: string | null;
  verifyUrl: string;
  expiresInMinutes: number;
};

export function renderVerificationEmail(params: VerificationEmailParams): EmailTemplateContent {
  const name = escapeHtml(greeting(params.displayName));
  const url = escapeHtml(params.verifyUrl);

  return {
    subject: "Xác thực email IELTS Water",
    html: wrapHtml(`
      <p>Chào ${name},</p>
      <p>Bấm vào liên kết dưới đây để xác thực email cho tài khoản IELTS Water của bạn:</p>
      <p><a href="${url}">${url}</a></p>
      <p>Liên kết này hết hạn sau ${params.expiresInMinutes} phút. Nếu bạn không tạo tài khoản này, hãy bỏ qua email.</p>
    `),
    text: `Chào ${greeting(params.displayName)},

Bấm vào liên kết dưới đây để xác thực email cho tài khoản IELTS Water của bạn:
${params.verifyUrl}

Liên kết này hết hạn sau ${params.expiresInMinutes} phút. Nếu bạn không tạo tài khoản này, hãy bỏ qua email.

— IELTS Water`,
  };
}

export type PasswordResetEmailParams = {
  displayName: string | null;
  resetUrl: string;
  expiresInMinutes: number;
};

export function renderPasswordResetEmail(params: PasswordResetEmailParams): EmailTemplateContent {
  const name = escapeHtml(greeting(params.displayName));
  const url = escapeHtml(params.resetUrl);

  return {
    subject: "Đặt lại mật khẩu IELTS Water",
    html: wrapHtml(`
      <p>Chào ${name},</p>
      <p>Có người (hy vọng là bạn) yêu cầu đặt lại mật khẩu cho tài khoản IELTS Water. Bấm vào liên kết dưới đây để đặt mật khẩu mới:</p>
      <p><a href="${url}">${url}</a></p>
      <p>Liên kết này hết hạn sau ${params.expiresInMinutes} phút và chỉ dùng được một lần. Nếu bạn không yêu cầu việc này, hãy bỏ qua email — mật khẩu hiện tại của bạn không đổi.</p>
    `),
    text: `Chào ${greeting(params.displayName)},

Có người (hy vọng là bạn) yêu cầu đặt lại mật khẩu cho tài khoản IELTS Water. Bấm vào liên kết dưới đây để đặt mật khẩu mới:
${params.resetUrl}

Liên kết này hết hạn sau ${params.expiresInMinutes} phút và chỉ dùng được một lần. Nếu bạn không yêu cầu việc này, hãy bỏ qua email — mật khẩu hiện tại của bạn không đổi.

— IELTS Water`,
  };
}
