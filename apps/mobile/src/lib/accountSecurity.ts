import { PASSWORD_MIN_LENGTH } from "./account";
import { api, type ApiFailure, type ApiResult } from "./api";

/**
 * MOB-15 — the account-security calls the website's Settings page makes
 * (ACC-04, 06, 07, 08), on the same API. Every function resolves to an
 * ApiResult; the screen turns failures into Vietnamese with the helpers below.
 */

export type SessionSummary = {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  userAgent: string | null;
  current: boolean;
};

export async function listSessions(): Promise<ApiResult<SessionSummary[]>> {
  const result = await api<{ items: SessionSummary[] }>("/auth/sessions");
  return result.ok ? { ok: true, data: result.data.items, status: result.status } : result;
}

export const revokeOtherSessions = () => api<void>("/auth/sessions/revoke-others", { body: {} });
/** Ends every session including this one; the server clears the cookie. */
export const logoutEverywhere = () => api<void>("/auth/logout-all", { body: {} });
export const changePassword = (currentPassword: string, newPassword: string) => api<void>("/auth/password", { body: { currentPassword, newPassword } });
export const deactivateAccount = (password: string) => api<void>("/auth/deactivate", { body: { password } });
export const deleteAccount = (password: string) => api<void>("/auth/delete", { body: { password } });
/** Emails a 6-digit code to the signed-in learner's own address. */
export const sendVerificationCode = () => api<void>("/auth/email-verification/resend", { body: {} });

function generic(failure: ApiFailure): string {
  if (failure.kind === "network") return "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại nhé.";
  if (failure.status === 429) return "Bạn thử quá nhiều lần. Đợi một chút rồi thử lại.";
  if (failure.status === 401) return "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.";
  return "Chưa thực hiện được lúc này. Bạn thử lại sau một chút nhé.";
}

/** Field-level errors for the change-password form, plus a form-level fallback. */
export function passwordChangeErrors(failure: ApiFailure): { current?: string; next?: string; form?: string } {
  if (failure.kind === "http") {
    if (failure.code === "INVALID_CREDENTIALS") return { current: "Mật khẩu hiện tại không đúng." };
    if (failure.code === "ACCOUNT_TEMPORARILY_LOCKED") return { form: "Tài khoản tạm khoá do nhập sai nhiều lần. Thử lại sau ít phút." };
    if (failure.code === "VALIDATION_FAILED") {
      const fields = failure.fields ?? {};
      const out: { current?: string; next?: string; form?: string } = {};
      if (fields.currentPassword) out.current = "Hãy nhập mật khẩu hiện tại.";
      if (fields.newPassword) out.next = `Mật khẩu mới cần ít nhất ${PASSWORD_MIN_LENGTH} ký tự và phải khác mật khẩu cũ.`;
      return out.current || out.next ? out : { form: "Thông tin chưa hợp lệ." };
    }
  }
  return { form: generic(failure) };
}

/** Failure of a password-confirmed action (deactivate / delete). */
export function confirmPasswordError(failure: ApiFailure): { password?: string; form?: string } {
  if (failure.kind === "http") {
    if (failure.code === "INVALID_CREDENTIALS") return { password: "Mật khẩu không đúng." };
    if (failure.code === "ACCOUNT_TEMPORARILY_LOCKED") return { form: "Tài khoản tạm khoá do nhập sai nhiều lần. Thử lại sau ít phút." };
    if (failure.code === "VALIDATION_FAILED") return { password: "Hãy nhập mật khẩu của bạn." };
  }
  return { form: generic(failure) };
}

export function accountActionError(failure: ApiFailure): string {
  return generic(failure);
}

export function verificationCodeError(failure: ApiFailure): string {
  if (failure.kind === "http" && (failure.code === "EMAIL_VERIFICATION_CODE_INVALID" || failure.code === "VALIDATION_FAILED")) {
    return "Mã không đúng hoặc đã hết hạn. Nhập sai 5 lần thì mã bị khoá — khi đó hãy bấm Gửi lại mã.";
  }
  return generic(failure);
}
