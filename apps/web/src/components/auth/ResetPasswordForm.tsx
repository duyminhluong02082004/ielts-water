"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { confirmPasswordReset, type AuthFailure } from "../../lib/api/authClient";

const PASSWORD_MIN_LENGTH = 10;

/**
 * ACC-05 — confirm a reset. The token is whatever the emailed link carried
 * as `?token=`; a missing one is treated the same as an invalid one rather
 * than as a different, confusing state — both mean this page cannot do
 * anything useful without a fresh link.
 */
export function ResetPasswordForm() {
  const router = useRouter();
  const token = useSearchParams().get("token");

  const [newPassword, setNewPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !token) return;

    setSubmitting(true);
    setError(null);

    const result = await confirmPasswordReset({ token, newPassword });

    if (!result.ok) {
      setSubmitting(false);
      setError(messageFor(result.failure));
      return;
    }

    router.push("/login?reset=1");
  }

  if (!token) {
    return (
      <main className="mx-auto w-full max-w-md px-4 py-12">
        <h1 className="text-2xl font-bold text-slate-900">Liên kết không hợp lệ</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Liên kết đặt lại mật khẩu này thiếu thông tin cần thiết. Bạn có thể yêu cầu một liên kết mới.
        </p>
        <Link
          href="/forgot-password"
          className="mt-6 inline-block rounded-lg bg-cyan-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-800"
        >
          Yêu cầu liên kết mới
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-slate-900">Đặt lại mật khẩu</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">Nhập mật khẩu mới cho tài khoản của bạn.</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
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

        {error ? (
          <div role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm leading-relaxed text-rose-800">
            <p>{error}</p>
            {error === EXPIRED_MESSAGE ? (
              <Link href="/forgot-password" className="mt-2 inline-block font-medium text-rose-900 hover:underline">
                Yêu cầu liên kết mới
              </Link>
            ) : null}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-cyan-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cyan-800 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {submitting ? "Đang đặt lại…" : "Đặt lại mật khẩu"}
        </button>
      </form>
    </main>
  );
}

const EXPIRED_MESSAGE = "Liên kết này không còn hiệu lực — có thể đã hết hạn hoặc đã được dùng.";

function messageFor(failure: AuthFailure): string {
  switch (failure.kind) {
    case "reset_token_invalid":
      return EXPIRED_MESSAGE;
    case "validation":
      return `Mật khẩu cần ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`;
    case "network":
      return "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại nhé.";
    default:
      return "Không đặt lại được mật khẩu lúc này. Bạn thử lại sau một chút nhé.";
  }
}
