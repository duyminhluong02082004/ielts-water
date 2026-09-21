"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { deactivateAccount, deleteAccount } from "../../lib/api/authClient";
import { useAccount } from "./AccountProvider";

/**
 * ACC-08 — the two ways to leave, on the account page.
 *
 * Both are collapsed behind their own button and neither is reachable in one
 * click. Both ask for the current password, because that is what the API
 * requires and because typing it is a moment to notice what is about to
 * happen.
 *
 * The two are presented as genuinely different things rather than as a
 * gradient, because they are: one is a pause and one is the end. Putting them
 * side by side with similar wording is how someone picks the wrong one.
 */
type Action = "deactivate" | "delete";

export function LeaveAccount() {
  const { signOut } = useAccount();
  const router = useRouter();

  const [open, setOpen] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>, action: Action) {
    event.preventDefault();
    if (busy) return;

    const password = new FormData(event.currentTarget).get("password")?.toString() ?? "";
    if (password.length === 0) return;

    // Only for the irreversible one. A confirm() in front of deactivation
    // would be noise — it is undoable — and a dialog that appears for
    // everything is one people learn to dismiss without reading.
    if (action === "delete") {
      const confirmed = window.confirm(
        "Xoá tài khoản sẽ xoá vĩnh viễn toàn bộ từ vựng, bài làm và bài viết của bạn. Không thể hoàn tác. Bạn chắc chứ?",
      );
      if (!confirmed) return;
    }

    setBusy(true);
    setError(null);

    const result =
      action === "delete" ? await deleteAccount(password) : await deactivateAccount(password);

    if (!result.ok) {
      setBusy(false);
      setError(
        result.failure.kind === "invalid_credentials"
          ? "Mật khẩu không đúng."
          : result.failure.kind === "network"
            ? "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại nhé."
            : "Không thực hiện được lúc này. Bạn thử lại sau một chút nhé.",
      );
      return;
    }

    // The server has already revoked every session and cleared the cookie;
    // this brings the app's own state in line before navigating, so the header
    // does not show a signed-in learner who no longer exists.
    await signOut();
    router.push("/");
  }

  return (
    <section className="mt-12 rounded-xl border border-slate-200 p-5">
      <h2 className="text-sm font-semibold text-slate-900">Tạm dừng hoặc rời đi</h2>

      {/* --- deactivate: the reversible one --------------------------------- */}
      <div className="mt-4 border-t border-slate-100 pt-4">
        <h3 className="text-sm font-medium text-slate-800">Tạm khoá tài khoản</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">
          Bạn sẽ được đăng xuất khỏi mọi thiết bị và không đăng nhập được cho tới khi mở lại.{" "}
          <strong className="font-medium text-slate-700">
            Không có gì bị xoá — từ vựng, bài làm và bài viết của bạn vẫn còn nguyên.
          </strong>{" "}
          Đăng nhập lại bằng mật khẩu cũ là mở lại được.
        </p>

        {open === "deactivate" ? (
          <ConfirmForm
            action="deactivate"
            busy={busy}
            label="Tạm khoá tài khoản"
            onCancel={() => setOpen(null)}
            onSubmit={onSubmit}
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setOpen("deactivate");
              setError(null);
            }}
            className="mt-3 rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            Tạm khoá…
          </button>
        )}
      </div>

      {/* --- delete: the one that ends ------------------------------------- */}
      <div className="mt-6 border-t border-slate-100 pt-4">
        <h3 className="text-sm font-medium text-rose-800">Xoá tài khoản</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">
          Xoá vĩnh viễn tài khoản cùng{" "}
          <strong className="font-medium text-rose-800">
            toàn bộ từ vựng đã lưu, bài làm và bài viết
          </strong>{" "}
          của bạn. Không thể hoàn tác và không có bản sao nào được giữ lại. Email của bạn được giải
          phóng, nên sau này bạn vẫn có thể đăng ký lại — nhưng bắt đầu từ con số không.
        </p>

        {open === "delete" ? (
          <ConfirmForm
            action="delete"
            busy={busy}
            label="Xoá vĩnh viễn"
            danger
            onCancel={() => setOpen(null)}
            onSubmit={onSubmit}
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setOpen("delete");
              setError(null);
            }}
            className="mt-3 rounded-lg border border-rose-300 px-3 py-1.5 text-sm text-rose-700 hover:bg-rose-50"
          >
            Xoá tài khoản…
          </button>
        )}
      </div>

      {error ? (
        <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function ConfirmForm({
  action,
  busy,
  label,
  danger,
  onCancel,
  onSubmit,
}: {
  action: Action;
  busy: boolean;
  label: string;
  danger?: boolean;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>, action: Action) => void;
}) {
  return (
    <form onSubmit={(event) => onSubmit(event, action)} className="mt-3 space-y-3">
      <label htmlFor={`${action}-password`} className="block text-sm text-slate-700">
        Nhập mật khẩu để xác nhận
      </label>
      <input
        id={`${action}-password`}
        name="password"
        type="password"
        autoComplete="current-password"
        required
        className="w-full max-w-sm rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
      />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-300 ${
            danger ? "bg-rose-700 hover:bg-rose-800" : "bg-slate-800 hover:bg-slate-900"
          }`}
        >
          {busy ? "Đang xử lý…" : label}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          Huỷ
        </button>
      </div>
    </form>
  );
}
