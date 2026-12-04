"use client";

import { useEffect, useState } from "react";
import { ACCOUNT_SAVE_EVENT, dismissAccountSaveToast, isAccountSaveToastVisible, retryAccountSave } from "../../lib/content/accountSaveNotice";

/** True while the "not saved to your account" toast is on screen for this attempt (pages use it to leave room). */
export function useAccountSaveToastVisible(skill: string, attemptId: string): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const read = () => setVisible(isAccountSaveToastVisible(skill, attemptId));
    const timer = window.setTimeout(read, 0);
    window.addEventListener(ACCOUNT_SAVE_EVENT, read);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(ACCOUNT_SAVE_EVENT, read);
    };
  }, [skill, attemptId]);

  return visible;
}

/**
 * Shown on a review page when the result was kept on this device but could not be copied to the learner's
 * account. `retry` (when it makes sense: Reading's sync is idempotent) tries the copy again. The ✕ hides it for
 * this session only; the failure flag stays, so the retry path is not lost.
 */
export function AccountSaveBanner({ skill, attemptId, retry }: { skill: string; attemptId: string; retry?: () => Promise<boolean> }) {
  const visible = useAccountSaveToastVisible(skill, attemptId);
  const [busy, setBusy] = useState(false);

  if (!visible) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      aria-busy={busy}
      className="fixed bottom-24 left-1/2 z-[3000] flex w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 flex-wrap items-center justify-center gap-3 rounded-2xl border border-amber-300 bg-amber-100 py-3 pl-4 pr-10 text-sm font-semibold text-amber-900 shadow-lg"
    >
      <span>Chưa lưu được bài vào tài khoản. Kết quả chỉ nằm trên máy này.</span>
      {retry ? (
        <button
          type="button"
          disabled={busy}
          className="rounded-full border border-amber-700 px-3 py-1 text-xs font-bold hover:bg-amber-200 disabled:opacity-60"
          onClick={async () => {
            setBusy(true);
            await retryAccountSave(skill, attemptId, retry);
            setBusy(false);
          }}
        >
          {busy ? "Đang lưu…" : "Thử lưu lại"}
        </button>
      ) : null}
      <button
        type="button"
        aria-label="Đóng thông báo"
        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-base font-bold text-amber-900 hover:bg-amber-200"
        onClick={() => dismissAccountSaveToast(skill, attemptId)}
      >
        ✕
      </button>
    </div>
  );
}
