"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { appealStatus, submitAppeal, type AppealStatus } from "../../lib/api/adminClient";

const MESSAGE_MIN = 20;
const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

const formatDay = (iso: string) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));

function errorFor(code: string | undefined, status: number | null | undefined): string {
  switch (code) {
    case "INVALID_CREDENTIALS":
      return "Email hoặc mật khẩu không đúng.";
    case "ACCOUNT_TEMPORARILY_LOCKED":
      return "Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau khoảng 15 phút.";
    case "NOT_SUSPENDED":
      return "Tài khoản này hiện không bị khoá, nên không cần khiếu nại. Bạn có thể đăng nhập bình thường.";
    case "APPEAL_ALREADY_OPEN":
      return "Bạn đã có một khiếu nại đang chờ xem xét.";
    case "ACCOUNT_BANNED":
      return "Tài khoản đã bị khoá vĩnh viễn nên biểu mẫu khiếu nại đã đóng.";
    case "UNSUPPORTED_FILE":
      return "Chỉ nhận ảnh PNG, JPEG hoặc WebP.";
    case "IMAGE_TOO_LARGE":
      return "Mỗi ảnh tối đa 3 MB.";
    case "WRITE_LIMIT":
      return "Bạn đã gửi nhiều khiếu nại hôm nay. Hãy thử lại vào ngày mai.";
    default:
      return status === 429 ? "Bạn thao tác quá nhanh. Hãy thử lại sau một chút." : "Chưa thực hiện được. Hãy thử lại sau một chút.";
  }
}

/**
 * ADM-01 — /appeal: a suspended person cannot sign in, so they prove the account
 * with email + password (no session is created) and then explain, with up to
 * three screenshots. An admin reads it. After a permanent ban the form is closed
 * and only the contact address (if the site has one) is shown.
 */
export function AppealPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<AppealStatus | null>(null);
  const [message, setMessage] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function check(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await appealStatus({ email: email.trim(), password });
    setBusy(false);
    if (result.ok) setStatus(result.data);
    else setError(errorFor(result.code, result.status));
  }

  function pick(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (files.length > MAX_IMAGES) return setError("Tối đa 3 ảnh.");
    if (files.some((file) => !file.type.startsWith("image/") || file.size > MAX_IMAGE_BYTES)) return setError("Chỉ nhận ảnh (PNG, JPEG, WebP), mỗi ảnh tối đa 3 MB.");
    setError(null);
    setImages(files);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || message.trim().length < MESSAGE_MIN) return;
    setBusy(true);
    setError(null);
    const result = await submitAppeal({ email: email.trim(), password, message: message.trim(), images });
    setBusy(false);
    if (result.ok) setSent(true);
    else setError(errorFor(result.code, result.status));
  }

  const contact = status?.contactEmail ?? null;

  return (
    <main className="mx-auto w-full max-w-lg px-4 py-12">
      <h1 className="text-2xl font-bold text-slate-900">Khiếu nại việc khoá tài khoản</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">Nhập email và mật khẩu để xác nhận đây là tài khoản của bạn. Việc này không đăng nhập bạn vào tài khoản.</p>

      {sent ? (
        <p role="status" className="mt-6 rounded-lg bg-emerald-50 px-3 py-3 text-sm leading-relaxed text-emerald-800">
          Đã gửi khiếu nại. Quản trị viên sẽ xem xét và thông báo kết quả qua email. Trong thời gian này đồng hồ 30 ngày được dừng lại.
        </p>
      ) : !status ? (
        <form onSubmit={check} className="mt-6 space-y-4">
          <label className="block text-sm font-medium text-slate-700">
            Email
            <input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Mật khẩu
            <input type="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          {error ? <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
          <button type="submit" disabled={busy} className="rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-800 disabled:bg-slate-300">
            {busy ? "Đang kiểm tra…" : "Tiếp tục"}
          </button>
        </form>
      ) : (
        <div className="mt-6 space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm leading-relaxed text-slate-700">
            <p>
              Tài khoản bị khoá từ <strong>{formatDay(status.suspendedAt)}</strong>.
            </p>
            {status.reason ? <p className="mt-1">Lý do: {status.reason}</p> : null}
            {status.banned ? (
              <p className="mt-2 font-semibold text-rose-800">Tài khoản đã bị khoá vĩnh viễn. Biểu mẫu khiếu nại đã đóng.</p>
            ) : status.deadline ? (
              <p className="mt-2">
                Hạn khiếu nại: <strong>{formatDay(status.deadline)}</strong>. Quá hạn mà không khiếu nại hay liên hệ, tài khoản sẽ bị khoá vĩnh viễn.
              </p>
            ) : (
              <p className="mt-2">Đã có khiếu nại hoặc liên hệ: đồng hồ 30 ngày đã dừng.</p>
            )}
            {status.lastDecision ? (
              <p className="mt-2">
                Khiếu nại gần nhất: {status.lastDecision.status === "REJECTED" ? "chưa được chấp nhận" : "đã được chấp nhận"}
                {status.lastDecision.reason ? ` — ${status.lastDecision.reason}` : ""}.
              </p>
            ) : null}
          </div>

          {status.canAppeal && !status.openAppeal ? (
            <form onSubmit={submit} className="space-y-4">
              <label className="block text-sm font-medium text-slate-700">
                Giải trình của bạn
                <textarea
                  required
                  rows={6}
                  maxLength={3000}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder={`Vì sao bạn cho rằng việc khoá là nhầm lẫn? (ít nhất ${MESSAGE_MIN} ký tự)`}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Ảnh bằng chứng (không bắt buộc, tối đa 3 ảnh, mỗi ảnh ≤ 3 MB)
                <input type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={(event) => pick(event.target.files)} className="mt-1 block text-sm" />
              </label>
              {error ? <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
              <button type="submit" disabled={busy || message.trim().length < MESSAGE_MIN} className="rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-800 disabled:bg-slate-300">
                {busy ? "Đang gửi…" : "Gửi khiếu nại"}
              </button>
            </form>
          ) : status.openAppeal ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Bạn đã gửi khiếu nại ngày {formatDay(status.openAppeal.createdAt)}. Quản trị viên đang xem xét.</p>
          ) : null}

          {contact ? (
            <p className="text-sm text-slate-600">
              Bạn cũng có thể viết thư cho chúng tôi tại{" "}
              <a href={`mailto:${contact}`} className="font-semibold text-cyan-700 underline">
                {contact}
              </a>
              .
            </p>
          ) : null}
        </div>
      )}

      <p className="mt-8 text-sm">
        <Link href="/login" className="text-cyan-700 underline">
          ← Về trang đăng nhập
        </Link>
      </p>
    </main>
  );
}
