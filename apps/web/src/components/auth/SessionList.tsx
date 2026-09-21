"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchSessions, revokeOtherSessions, type SessionSummary } from "../../lib/api/authClient";

/**
 * ACC-07 — the learner's own sessions, and one button to end the others.
 *
 * The user-agent string is shown close to raw and is **not** parsed into
 * "Chrome on Windows". UA parsing is guesswork that is wrong often enough to
 * matter, and the whole purpose of this screen is spotting a session that is
 * not yours — a list that confidently names the wrong device defeats it.
 * What is trustworthy here is the *timing*, so that is what leads.
 */
export function SessionList() {
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const result = await fetchSessions();
    if (!result.ok) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setSessions(result.sessions);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function onRevoke() {
    if (busy) return;
    setBusy(true);
    await revokeOtherSessions();
    await load();
    setBusy(false);
  }

  const others = (sessions ?? []).filter((session) => !session.current).length;

  return (
    <section className="mt-10 rounded-xl border border-slate-200 p-5">
      <h2 className="text-sm font-semibold text-slate-900">Phiên đăng nhập</h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">
        Những nơi tài khoản của bạn đang đăng nhập. Nếu thấy một phiên lạ, hãy đăng xuất các thiết
        bị khác rồi đổi mật khẩu.
      </p>

      {failed ? (
        <p className="mt-3 text-sm text-slate-500">Chưa tải được danh sách phiên. Thử lại sau nhé.</p>
      ) : sessions === null ? (
        <div className="mt-4 h-16" aria-busy="true" />
      ) : (
        <>
          <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
            {sessions.map((session) => (
              <li key={session.id} className="py-3">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-sm font-medium text-slate-900">
                    Hoạt động lần cuối: {formatWhen(session.lastUsedAt)}
                  </span>
                  {session.current ? (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                      Thiết bị này
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Bắt đầu {formatWhen(session.createdAt)}
                </p>
                {session.userAgent ? (
                  <p className="mt-1 break-all font-mono text-[11px] leading-relaxed text-slate-400">
                    {session.userAgent}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>

          {others > 0 ? (
            <button
              type="button"
              onClick={onRevoke}
              disabled={busy}
              className="mt-4 rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:text-slate-400"
            >
              {busy ? "Đang đăng xuất…" : `Đăng xuất ${others} thiết bị khác`}
            </button>
          ) : (
            <p className="mt-4 text-sm text-slate-500">
              Bạn chỉ đang đăng nhập trên thiết bị này.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
