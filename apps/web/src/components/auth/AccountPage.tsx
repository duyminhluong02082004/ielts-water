"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { resendEmailVerification, updateAccount } from "../../lib/api/authClient";
import { useAccount } from "./AccountProvider";
import { ChangePassword } from "./ChangePassword";
import { LeaveAccount } from "./LeaveAccount";
import { NotificationSettings } from "./NotificationSettings";
import { SessionList } from "./SessionList";

/**
 * ACC-02 — the learner's own account.
 *
 * Deliberately small. `ACC-10` is the consolidated settings hub; this is the
 * page that has to exist first, and building it as a settings page now would
 * be building `ACC-10` badly and early.
 *
 * Email verification (`ACC-04`) is the one piece of "not finished yet" this
 * page used to have to state plainly. It is finished now — a real resend
 * button below, rather than a note that the feature does not exist.
 */
export function AccountPage() {
  const { state, refresh, signOut } = useAccount();
  const router = useRouter();

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [resending, setResending] = useState(false);
  const [resendState, setResendState] = useState<"idle" | "sent" | "error">("idle");

  const account = state.status === "signed-in" ? state.account : null;

  // A signed-out visitor is sent to sign in rather than shown an empty
  // account page. Waits for "signed-out" specifically — redirecting while
  // still "loading" would bounce a signed-in learner on every page load.
  useEffect(() => {
    if (state.status === "signed-out") router.replace("/login");
  }, [state.status, router]);

  if (state.status === "loading" || !account) {
    return <div className="min-h-[50vh]" aria-busy="true" />;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError(null);
    setSaved(false);

    const trimmed = new FormData(event.currentTarget).get("displayName")?.toString().trim() ?? "";
    const result = await updateAccount({ displayName: trimmed.length > 0 ? trimmed : null });

    setSaving(false);

    if (!result.ok) {
      setError(
        result.failure.kind === "network"
          ? "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại nhé."
          : "Không lưu được lúc này. Bạn thử lại sau một chút nhé.",
      );
      return;
    }

    // Re-read rather than trusting the local copy: the header shows this name
    // too, and two sources of truth for it would drift.
    await refresh();
    setSaved(true);
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12">
      <h1 className="text-2xl font-bold text-slate-900">Tài khoản</h1>
      <p className="mt-2 text-sm text-slate-600">Thông tin tài khoản của bạn.</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-6">
        <div>
          <label htmlFor="displayName" className="mb-1.5 block text-sm font-medium text-slate-800">
            Tên hiển thị
          </label>
          <input
            id="displayName"
            type="text"
            autoComplete="name"
            name="displayName"
            maxLength={100}
            // Uncontrolled, seeded by `defaultValue` and re-seeded by `key`
            // when the account changes. The controlled version needed an
            // effect to seed it once the session had loaded — and a setState
            // in an effect body is the cascading-render pattern the workspace
            // autosave already learned to avoid. Removing the state is a
            // better answer than deferring the write.
            defaultValue={account.displayName ?? ""}
            key={account.id}
            onChange={() => setSaved(false)}
            placeholder="Chưa đặt"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
          />
          <p className="mt-1.5 text-xs text-slate-500">
            Để trống nếu bạn muốn hiển thị bằng email.
          </p>
        </div>

        {error ? (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {error}
          </p>
        ) : null}

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-800 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {saving ? "Đang lưu…" : "Lưu"}
          </button>
          <span aria-live="polite" className="text-sm text-slate-500">
            {saved ? "Đã lưu" : ""}
          </span>
        </div>
      </form>

      <dl className="mt-10 divide-y divide-slate-200 border-t border-slate-200 text-sm">
        <Row label="Email">
          <span className="text-slate-900">{account.email}</span>
          {!account.emailVerified ? (
            <div className="mt-1.5">
              <p className="text-xs text-slate-500">Chưa xác minh.</p>
              <button
                type="button"
                disabled={resending}
                onClick={async () => {
                  setResending(true);
                  setResendState("idle");
                  const result = await resendEmailVerification();
                  setResending(false);
                  setResendState(result.ok ? "sent" : "error");
                  if (result.ok) window.location.assign(`/verify-email?email=${encodeURIComponent(account.email)}`);
                }}
                className="mt-1 text-xs font-medium text-cyan-700 hover:underline disabled:text-slate-400"
              >
                {resending ? "Đang gửi…" : "Gửi mã xác thực"}
              </button>
              {resendState === "sent" ? (
                <p role="status" className="mt-1 text-xs text-emerald-700">
                  Đã gửi mã. Kiểm tra hộp thư của bạn.
                </p>
              ) : null}
              {resendState === "error" ? (
                <p role="alert" className="mt-1 text-xs text-rose-700">
                  Không gửi được lúc này. Bạn thử lại sau một chút nhé.
                </p>
              ) : null}
            </div>
          ) : null}
        </Row>
        <Row label="Vai trò">
          <span className="text-slate-900">{roleLabel(account.role)}</span>
        </Row>
        <Row label="Tham gia từ">
          <span className="text-slate-900">{formatDate(account.createdAt)}</span>
        </Row>
      </dl>

      <div className="mt-10 flex flex-wrap items-center gap-4 border-t border-slate-200 pt-6">
        <button
          type="button"
          onClick={async () => {
            await signOut();
            router.push("/");
          }}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          Đăng xuất
        </button>
        <Link href="/" className="text-sm text-slate-500 hover:text-slate-900">
          Về trang chủ
        </Link>
      </div>

      <ChangePassword />

      <NotificationSettings />

      <SessionList />

      <LeaveAccount />
    </main>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-4 py-4">
      <dt className="text-slate-500">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function roleLabel(role: "LEARNER" | "TEACHER" | "ADMIN"): string {
  if (role === "TEACHER") return "Giáo viên";
  if (role === "ADMIN") return "Quản trị";
  return "Học viên";
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}
