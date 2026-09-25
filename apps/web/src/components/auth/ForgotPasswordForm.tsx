"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { requestPasswordReset } from "../../lib/api/authClient";

/**
 * ACC-05 — request a reset link.
 *
 * The server answers the same way whether or not the email has an account
 * (`AuthService.requestPasswordReset`), so this form shows the same success
 * message every time too — there is nothing for it to branch on without
 * undoing the whole point of that design.
 */
export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setError(null);

    const result = await requestPasswordReset(email);

    setSubmitting(false);
    if (!result.ok) {
      setError(
        result.failure.kind === "network"
          ? "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại nhé."
          : "Không gửi được yêu cầu lúc này. Bạn thử lại sau một chút nhé.",
      );
      return;
    }

    setSent(true);
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-slate-900">Quên mật khẩu</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        Nhập email tài khoản của bạn. Nếu email này có tài khoản, chúng tôi sẽ gửi một liên kết để đặt lại mật khẩu.
      </p>

      {sent ? (
        <div role="status" className="mt-8 rounded-lg bg-cyan-50 px-4 py-3 text-sm leading-relaxed text-cyan-900">
          Nếu <span className="font-medium">{email}</span> có tài khoản, một email chứa liên kết đặt lại mật khẩu vừa
          được gửi tới đó. Liên kết có hiệu lực trong 30 phút.
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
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
            {submitting ? "Đang gửi…" : "Gửi liên kết đặt lại mật khẩu"}
          </button>
        </form>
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
