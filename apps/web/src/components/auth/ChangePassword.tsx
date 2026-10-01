"use client";

import { useState, type FormEvent } from "react";
import { changePassword } from "../../lib/api/authClient";

const PASSWORD_MIN_LENGTH = 10;

/**
 * ACC-06 — change password while signed in.
 *
 * The consequence is stated before the form rather than after: this signs
 * every other device out. That is the right behaviour — if the password is
 * being changed because it leaked, the sessions someone else holds are
 * exactly what has to stop working — but it is also surprising, and a learner
 * who discovers it by being logged out of their phone learns to distrust the
 * setting rather than to use it.
 */
export function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = data.get("currentPassword")?.toString() ?? "";
    const newPassword = data.get("newPassword")?.toString() ?? "";
    const repeat = data.get("repeatPassword")?.toString() ?? "";

    // Checked here rather than server-side on purpose: a typo in the repeat
    // field is the learner's own slip, and there is nothing for the API to
    // decide about it.
    if (newPassword !== repeat) {
      setError("Hai ô mật khẩu mới chưa khớp nhau.");
      return;
    }

    setBusy(true);
    setError(null);

    const result = await changePassword({ currentPassword, newPassword });
    setBusy(false);

    if (!result.ok) {
      setError(
        result.failure.kind === "invalid_credentials"
          ? "Mật khẩu hiện tại không đúng."
          : result.failure.kind === "validation"
            ? `Mật khẩu mới cần ít nhất ${PASSWORD_MIN_LENGTH} ký tự và phải khác mật khẩu cũ.`
            : result.failure.kind === "network"
              ? "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại nhé."
              : "Không đổi được mật khẩu lúc này. Bạn thử lại sau một chút nhé.",
      );
      return;
    }

    // No sign-out and no redirect: the server issued this device a fresh
    // session, so the learner stays exactly where they were.
    form.reset();
    setDone(true);
    setOpen(false);
  }

  return (
    // id: the header's account menu links "Cài đặt" here.
    <section id="account-settings" className="mt-10 scroll-mt-24 rounded-xl border border-slate-200 p-5">
      <h2 className="text-sm font-semibold text-slate-900">Đổi mật khẩu</h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">
        Bạn cần nhập mật khẩu hiện tại.{" "}
        <strong className="font-medium text-slate-700">
          Đổi xong, mọi thiết bị khác sẽ bị đăng xuất
        </strong>{" "}
        — thiết bị này thì không.
      </p>

      {done && !open ? (
        <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.
        </p>
      ) : null}

      {open ? (
        <form onSubmit={onSubmit} className="mt-4 max-w-sm space-y-4">
          <Field id="currentPassword" label="Mật khẩu hiện tại" autoComplete="current-password" />
          <Field
            id="newPassword"
            label="Mật khẩu mới"
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
            hint={`Ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`}
          />
          <Field id="repeatPassword" label="Nhập lại mật khẩu mới" autoComplete="new-password" />

          {error ? (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-800 disabled:bg-slate-300"
            >
              {busy ? "Đang đổi…" : "Đổi mật khẩu"}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
            >
              Huỷ
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setDone(false);
            setError(null);
          }}
          className="mt-3 rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
        >
          Đổi mật khẩu…
        </button>
      )}
    </section>
  );
}

function Field({
  id,
  label,
  autoComplete,
  minLength,
  hint,
}: {
  id: string;
  label: string;
  autoComplete: string;
  minLength?: number;
  hint?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-800">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type="password"
        autoComplete={autoComplete}
        minLength={minLength}
        required
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
      />
      {hint ? <p className="mt-1.5 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}
