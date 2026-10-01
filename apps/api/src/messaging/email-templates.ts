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
