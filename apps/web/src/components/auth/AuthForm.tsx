"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { login, reactivate, register, type AuthFailure } from "../../lib/api/authClient";
import { useAccount } from "./AccountProvider";

/**
 * ACC-01 — one component for both sign-in and sign-up.
 *
 * They share every line except the endpoint, the copy and one field, and two
 * near-identical forms is two places for the error handling to drift.
 *
 * All learner-facing copy is Vietnamese and chosen here from the failure
 * `kind`. The API's `message` is English developer copy and is never shown
 * (PLAT-02 §5) — it exists for whoever is reading a log, not for the person
 * trying to sign in.
 */

type Mode = "login" | "register";

const PASSWORD_MIN_LENGTH = 10;

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const { refresh } = useAccount();
  // ACC-05 — ResetPasswordForm sends a learner here with `?reset=1` after a
  // successful reset. A query param rather than a passed prop: the redirect
  // is a full navigation, not a client-side handoff with state to carry.
  const justReset = useSearchParams().get("reset") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  // ACC-10: sign-up needs an explicit agreement; the API enforces it too.
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // ACC-08. Reactivation is a separate call, so a deactivated account needs an
  // explicit offer here — telling the learner to "just sign in again" would be
  // a dead end, since login answers ACCOUNT_DEACTIVATED every time.
  const [canReactivate, setCanReactivate] = useState(false);
  // ADM-01: a suspended account can appeal; a banned one only shows the contact address.
  const [moderation, setModeration] = useState<{ kind: "suspended" | "banned"; contactEmail: string | null } | null>(null);

  const isRegister = mode === "register";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (isRegister && !acceptedTerms) {
      setError("Bạn cần đồng ý với Điều khoản sử dụng và Chính sách quyền riêng tư để tạo tài khoản.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setCanReactivate(false);
    setModeration(null);

    const result = isRegister
      ? await register({
          email,
          password,
          ...(displayName.trim() ? { displayName: displayName.trim() } : {}),
          acceptTerms: true,
        })
      : await login({ email, password });

    if (!result.ok) {
      // ACC-09: right password, unconfirmed email — a fresh code was emailed.
      if (result.failure.kind === "not_verified") {
        router.push(`/verify-email?email=${encodeURIComponent(result.failure.email || email.trim())}`);
        return;
      }
      setSubmitting(false);
      setError(messageFor(result.failure, mode));
      if (result.failure.kind === "deactivated") setCanReactivate(true);
      if (result.failure.kind === "suspended" || result.failure.kind === "banned") setModeration({ kind: result.failure.kind, contactEmail: result.failure.contactEmail });
      return;
    }

    // ACC-09: registering emailed a code; the account signs in once it is entered.
    if ("pendingVerification" in result) {
      router.push(`/verify-email?email=${encodeURIComponent(result.pendingVerification)}`);
      return;
    }

    // The cookie is already set by the response; this makes the rest of the
    // app aware of it before we navigate, so the header is correct on arrival
    // rather than correcting itself a moment later.
    await refresh();
    router.push("/");
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-slate-900">
        {isRegister ? "Tạo tài khoản" : "Đăng nhập"}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        {isRegister
          ? "Tài khoản để lưu từ vựng, bài viết và tiến độ của bạn."
          : "Đăng nhập để tiếp tục việc học của bạn."}
      </p>

      {!isRegister && justReset ? (
        <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm leading-relaxed text-emerald-800">
          Mật khẩu đã được đặt lại. Đăng nhập bằng mật khẩu mới của bạn.
        </p>
      ) : null}

      <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
        <Field label="Email" htmlFor="email">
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
        </Field>

        {isRegister ? (
          <Field label="Tên hiển thị" htmlFor="displayName" optional>
            <input
              id="displayName"
              name="displayName"
              type="text"
              autoComplete="name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
            />
          </Field>
        ) : null}

        <Field
          label="Mật khẩu"
          htmlFor="password"
          hint={isRegister ? `Ít nhất ${PASSWORD_MIN_LENGTH} ký tự.` : undefined}
        >
          <input
            id="password"
            name="password"
            type="password"
            // `new-password` tells a password manager to offer a generated
            // one on sign-up and not to autofill the existing one.
            autoComplete={isRegister ? "new-password" : "current-password"}
            required
            minLength={isRegister ? PASSWORD_MIN_LENGTH : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
          />
        </Field>

        {isRegister ? (
          <div className="flex items-start gap-2">
            <input
              id="acceptTerms"
              name="acceptTerms"
              type="checkbox"
              checked={acceptedTerms}
              aria-required="true"
              onChange={(event) => {
                setAcceptedTerms(event.target.checked);
                if (event.target.checked) setError(null);
              }}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-cyan-700 focus:ring-cyan-600"
            />
            <label htmlFor="acceptTerms" className="text-sm leading-relaxed text-slate-700">
              Tôi đã đọc và đồng ý với{" "}
              <Link href="/terms" target="_blank" rel="noopener noreferrer" className="font-medium text-cyan-700 hover:underline">
                Điều khoản sử dụng
              </Link>{" "}
              và{" "}
              <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="font-medium text-cyan-700 hover:underline">
                Chính sách quyền riêng tư
              </Link>
            </label>
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm leading-relaxed text-rose-800">
            <p>{error}</p>
            {moderation ? (
              <div className="mt-2 space-y-1">
                {moderation.kind === "suspended" ? (
                  <Link href="/appeal" className="inline-block rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800">
                    Khiếu nại / gửi bằng chứng
                  </Link>
                ) : null}
                {moderation.contactEmail ? (
                  <p className="text-xs">
                    Liên hệ quản trị viên: <a href={`mailto:${moderation.contactEmail}`} className="font-semibold underline">{moderation.contactEmail}</a>
                  </p>
                ) : null}
              </div>
            ) : null}
            {canReactivate ? (
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  setSubmitting(true);
                  setError(null);
                  const result = await reactivate({ email, password });
                  if (!result.ok) {
                    setSubmitting(false);
                    setError(messageFor(result.failure, mode));
                    return;
                  }
                  await refresh();
                  router.push("/");
                }}
                className="mt-2 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:bg-slate-300"
              >
                Mở khoá tài khoản và đăng nhập
              </button>
            ) : null}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={submitting || (isRegister && !acceptedTerms)}
          className="w-full rounded-lg bg-cyan-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cyan-800 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {submitting
            ? isRegister
              ? "Đang tạo tài khoản…"
              : "Đang đăng nhập…"
            : isRegister
              ? "Tạo tài khoản"
              : "Đăng nhập"}
        </button>
      </form>

      <p className="mt-6 text-sm text-slate-600">
        {isRegister ? (
          <>
            Đã có tài khoản?{" "}
            <Link href="/login" className="font-medium text-cyan-700 hover:underline">
              Đăng nhập
            </Link>
          </>
        ) : (
          <>
            Chưa có tài khoản?{" "}
            <Link href="/register" className="font-medium text-cyan-700 hover:underline">
              Tạo tài khoản
            </Link>
          </>
        )}
      </p>

      {isRegister ? null : (
        <p className="mt-2 text-xs text-slate-500">
          <Link href="/forgot-password" className="font-medium text-cyan-700 hover:underline">
            Quên mật khẩu?
          </Link>
        </p>
      )}
    </main>
  );
}

function Field({
  label,
  htmlFor,
  hint,
  optional,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-slate-800">
        {label}
        {optional ? <span className="ml-1 font-normal text-slate-400">(không bắt buộc)</span> : null}
      </label>
      {children}
      {hint ? <p className="mt-1.5 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

/**
 * Vietnamese copy per failure kind.
 *
 * `invalid_credentials` deliberately says "email hoặc mật khẩu không đúng"
 * without saying which. The server already refuses to distinguish them — it
 * even spends the same time on both — and a message here that narrowed it
 * down would hand back the account-enumeration signal the API was careful
 * not to give.
 */
function messageFor(failure: AuthFailure, mode: Mode): string {
  switch (failure.kind) {
    case "invalid_credentials":
      return "Email hoặc mật khẩu không đúng.";
    case "email_taken":
      return "Email này đã có tài khoản. Bạn thử đăng nhập xem.";
    case "locked":
      return "Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau khoảng 15 phút.";
    case "deactivated":
      // The password was right — saying "sai mật khẩu" here would send someone
      // to reset a password that was never wrong (ACC-08). Reactivation is a
      // separate call, so the offer below is what actually does it; an earlier
      // draft of this string said "sign in again", which is a dead end because
      // login answers ACCOUNT_DEACTIVATED every time.
      return "Tài khoản này đang tạm khoá.";
    case "suspended":
      return "Tài khoản của bạn đã bị khoá. Bạn có thể khiếu nại và gửi bằng chứng; nếu không khiếu nại trong 30 ngày kể từ khi bị khoá, tài khoản sẽ bị khoá vĩnh viễn.";
    case "banned":
      return "Tài khoản đã bị khoá vĩnh viễn.";
    case "reset_code_invalid":
    case "verification_code_invalid":
    case "not_verified":
      // Unreachable as a message: the first two only come from their own
      // confirm endpoints, and not_verified navigates to the code page above.
      // Handled because AuthFailure is one shared union and the switch must
      // stay exhaustive.
      return "Không đăng nhập được lúc này. Bạn thử lại sau một chút nhé.";
    case "validation":
      if (failure.fields.acceptTerms) {
        return "Bạn cần đồng ý với Điều khoản sử dụng và Chính sách quyền riêng tư để tạo tài khoản.";
      }
      if (failure.fields.password) {
        return `Mật khẩu cần ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`;
      }
      if (failure.fields.email) {
        return "Email chưa đúng định dạng.";
      }
      return "Thông tin chưa hợp lệ. Bạn kiểm tra lại giúp mình nhé.";
    case "network":
      return "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại nhé.";
    case "unexpected":
      return mode === "register"
        ? "Không tạo được tài khoản lúc này. Bạn thử lại sau một chút nhé."
        : "Không đăng nhập được lúc này. Bạn thử lại sau một chút nhé.";
  }
}
