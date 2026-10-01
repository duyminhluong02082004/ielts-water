"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { confirmPasswordReset, requestPasswordReset, type AuthFailure } from "../../lib/api/authClient";
import { CodeInput, RESEND_COOLDOWN_SECONDS } from "./CodeInput";

const PASSWORD_MIN_LENGTH = 10;

/**
 * ACC-05/ACC-09 — forgot password in two steps on one page: the email, then
 * the 6-digit code that was emailed plus the new password.
 *
 * The server answers the request the same way whether or not the email has
 * an account, so step two looks the same either way too — there is nothing
 * to branch on without undoing that design.
 */
export function ForgotPasswordForm() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function sendCode() {
    setSubmitting(true);
    setError(null);
    const result = await requestPasswordReset(email);
    setSubmitting(false);
    if (!result.ok) {
      setError(
        result.failure.kind === "network"
          ? "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại nhé."
          : result.failure.kind === "validation"
            ? "Email chưa đúng định dạng."
            : "Không gửi được yêu cầu lúc này. Bạn thử lại sau một chút nhé.",
      );
      return false;
    }
    setCooldown(RESEND_COOLDOWN_SECONDS);
    return true;
  }

  async function onRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !email.trim()) return;
    if (await sendCode()) setStep("code");
  }

  async function onConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || code.length !== 6) return;
    setSubmitting(true);
    setError(null);
    const result = await confirmPasswordReset({ email, code, newPassword });
    if (!result.ok) {
      setSubmitting(false);
      setError(messageFor(result.failure));
      return;
    }
    router.push("/login?reset=1");
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-slate-900">Quên mật khẩu</h1>

      {step === "email" ? (
        <>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Nhập email tài khoản của bạn. Nếu email này có tài khoản, chúng tôi sẽ gửi một mã gồm 6 chữ số để đặt lại mật khẩu.
          </p>
          <form onSubmit={onRequest} className="mt-8 space-y-5" noValidate>
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-800">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
              />
            </div>
            {error ? (
              <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm leading-relaxed text-rose-800">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-cyan-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cyan-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {submitting ? "Đang gửi…" : "Gửi mã đặt lại mật khẩu"}
            </button>
          </form>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Nếu <span className="font-semibold text-slate-900">{email}</span> có tài khoản, một mã gồm 6 chữ số vừa được gửi tới đó. Mã có
            hiệu lực trong 10 phút. Không thấy email? Kiểm tra cả mục Spam/Quảng cáo.
          </p>
          <form onSubmit={onConfirm} className="mt-8 space-y-5" noValidate>
            <div>
              <label htmlFor="code" className="mb-1.5 block text-sm font-medium text-slate-800">
                Mã trong email
              </label>
              <CodeInput value={code} onChange={setCode} />
            </div>
            <div>
              <label htmlFor="newPassword" className="mb-1.5 block text-sm font-medium text-slate-800">
                Mật khẩu mới
              </label>
              <input
                id="newPassword"
                name="newPassword"
                type="password"
                autoComplete="new-password"
                required
                minLength={PASSWORD_MIN_LENGTH}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
              />
              <p className="mt-1.5 text-xs text-slate-500">Ít nhất {PASSWORD_MIN_LENGTH} ký tự.</p>
            </div>
            {notice ? (
              <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                {notice}
              </p>
            ) : null}
            {error ? (
              <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm leading-relaxed text-rose-800">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={submitting || code.length !== 6}
              className="w-full rounded-lg bg-cyan-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cyan-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {submitting ? "Đang đặt lại…" : "Đặt lại mật khẩu"}
            </button>
          </form>
          <p className="mt-6 text-sm text-slate-600">
            Chưa nhận được mã?{" "}
            <button
              type="button"
              disabled={cooldown > 0 || submitting}
              onClick={async () => {
                if (await sendCode()) {
                  setCode("");
                  setNotice("Đã gửi mã mới. Mã cũ không còn dùng được.");
                }
              }}
              className="font-medium text-cyan-700 hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
            >
              {cooldown > 0 ? `Gửi lại sau ${cooldown} giây` : "Gửi lại mã"}
            </button>
            {" · "}
            <button type="button" onClick={() => setStep("email")} className="font-medium text-cyan-700 hover:underline">
              Đổi email
            </button>
          </p>
        </>
      )}

      <p className="mt-6 text-sm text-slate-600">
        Nhớ ra mật khẩu rồi?{" "}
        <Link href="/login" className="font-medium text-cyan-700 hover:underline">
          Đăng nhập
        </Link>
      </p>
    </main>
  );
}

function messageFor(failure: AuthFailure): string {
  switch (failure.kind) {
    case "reset_code_invalid":
      return "Mã không đúng hoặc đã hết hạn. Nhập sai 5 lần thì mã sẽ bị khoá — khi đó hãy bấm Gửi lại mã.";
    case "validation":
      if (failure.fields.newPassword) return `Mật khẩu cần ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`;
      return "Mã gồm đúng 6 chữ số.";
    case "network":
      return "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại nhé.";
    default:
      return "Không đặt lại được mật khẩu lúc này. Bạn thử lại sau một chút nhé.";
  }
}
