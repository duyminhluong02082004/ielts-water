"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { resendEmailCode, verifyEmailCode, type AuthFailure } from "../../lib/api/authClient";
import { useAccount } from "./AccountProvider";
import { CodeInput, RESEND_COOLDOWN_SECONDS } from "./CodeInput";

/**
 * ACC-09 — confirm an email with the 6-digit code that was emailed, which
 * also signs in. Reached right after registering, after signing in to an
 * unconfirmed account (both pass `?email=`), or from the account page.
 */
export function VerifyEmailPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { state, refresh } = useAccount();
  const signedInEmail = state.status === "signed-in" ? state.account.email : "";
  const email = params.get("email") || signedInEmail;
  const alreadyVerified = state.status === "signed-in" && state.account.emailVerified;

  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // A code was just sent by registering / signing in, so the resend button
  // starts cooling down rather than inviting an immediate second email.
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || code.length !== 6 || !email) return;
    setSubmitting(true);
    setError(null);
    const result = await verifyEmailCode({ email, code });
    if (!result.ok) {
      setSubmitting(false);
      setError(messageFor(result.failure));
      return;
    }
    await refresh();
    router.push("/?verified=1");
  }

  async function onResend() {
    if (cooldown > 0 || !email) return;
    setError(null);
    const result = await resendEmailCode(email);
    if (!result.ok) {
      setError(result.failure.kind === "network" ? "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại nhé." : "Không gửi lại được lúc này.");
      return;
    }
    setCode("");
    setNotice("Đã gửi mã mới. Mã cũ không còn dùng được.");
    setCooldown(RESEND_COOLDOWN_SECONDS);
  }

  if (alreadyVerified) {
    return (
      <main className="mx-auto w-full max-w-md px-4 py-12">
        <h1 className="text-2xl font-bold text-slate-900">Email đã được xác thực</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">Tài khoản {signedInEmail} đã xác thực xong.</p>
        <Link href="/" className="mt-6 inline-block rounded-lg bg-cyan-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-800">
          Về trang chủ
        </Link>
      </main>
    );
  }

  if (!email) {
    return (
      <main className="mx-auto w-full max-w-md px-4 py-12">
        <h1 className="text-2xl font-bold text-slate-900">Xác thực email</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">Đăng nhập để nhận mã xác thực gửi tới email của bạn.</p>
        <Link href="/login" className="mt-6 inline-block rounded-lg bg-cyan-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-800">
          Đăng nhập
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-slate-900">Nhập mã xác thực</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        Chúng tôi đã gửi một mã gồm 6 chữ số tới <span className="font-semibold text-slate-900">{email}</span>. Mã có hiệu lực trong 10 phút.
        Không thấy email? Kiểm tra cả mục Spam/Quảng cáo.
      </p>

      <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
        <CodeInput value={code} onChange={setCode} />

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
          {submitting ? "Đang xác thực…" : "Xác thực và vào học"}
        </button>
      </form>

      <p className="mt-6 text-sm text-slate-600">
        Chưa nhận được mã?{" "}
        <button
          type="button"
          onClick={() => void onResend()}
          disabled={cooldown > 0}
          className="font-medium text-cyan-700 hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
        >
          {cooldown > 0 ? `Gửi lại sau ${cooldown} giây` : "Gửi lại mã"}
        </button>
      </p>
    </main>
  );
}

function messageFor(failure: AuthFailure): string {
  switch (failure.kind) {
    case "verification_code_invalid":
      return "Mã không đúng hoặc đã hết hạn. Nhập sai 5 lần thì mã sẽ bị khoá — khi đó hãy bấm Gửi lại mã.";
    case "validation":
      return "Mã gồm đúng 6 chữ số.";
    case "network":
      return "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại nhé.";
    default:
      return "Không xác thực được lúc này. Bạn thử lại sau một chút nhé.";
  }
}
