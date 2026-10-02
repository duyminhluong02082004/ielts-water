"use client";

import { useEffect, useState } from "react";
import { getNotificationPreferences, updateNotificationPreferences, type NotificationPreferences } from "../../lib/api/notificationsClient";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Ho_Chi_Minh";
  } catch {
    return "Asia/Ho_Chi_Minh";
  }
}

/**
 * NOTIF-02 — the one notification a learner opts into today: a daily
 * "words due for review" reminder (off until asked for, NOTIF-01 §4).
 * Results of things they asked for and security notices always arrive.
 */
export function NotificationSettings() {
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getNotificationPreferences().then((result) => {
      if (cancelled) return;
      if (result.ok) setPreferences(result.data);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (next: NotificationPreferences["vocabularyDue"]) => {
    setSaving(true);
    setSaved(false);
    setFailed(false);
    const result = await updateNotificationPreferences({ vocabularyDue: { ...next, timeZone: browserTimeZone() } });
    setSaving(false);
    if (result.ok) {
      setPreferences(result.data);
      setSaved(true);
    } else {
      setFailed(true);
    }
  };

  const vocabulary = preferences?.vocabularyDue;

  return (
    <section id="notifications" className="mt-10 scroll-mt-24 rounded-xl border border-slate-200 p-5">
      <h2 className="text-sm font-semibold text-slate-900">Thông báo</h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">
        Kết quả chấm Writing, nhận xét Speaking, giải thích AI và cảnh báo bảo mật luôn được báo trên chuông. Nhắc ôn từ vựng chỉ có khi bạn bật.
      </p>

      {!preferences && !failed ? <p className="mt-4 text-sm text-slate-500">Đang tải…</p> : null}
      {failed && !preferences ? <p className="mt-4 text-sm text-rose-700">Chưa tải được cài đặt thông báo.</p> : null}

      {vocabulary ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
          <label className="flex items-center gap-3 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              className="h-4 w-4 accent-cyan-600"
              checked={vocabulary.enabled}
              disabled={saving}
              onChange={(event) => void save({ ...vocabulary, enabled: event.target.checked })}
            />
            Nhắc tôi khi có từ vựng đến hạn ôn (tối đa 1 lần mỗi ngày)
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            Từ
            <select
              className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
              value={vocabulary.preferredHour}
              disabled={saving || !vocabulary.enabled}
              onChange={(event) => void save({ ...vocabulary, preferredHour: Number(event.target.value) })}
            >
              {HOURS.map((hour) => (
                <option key={hour} value={hour}>
                  {String(hour).padStart(2, "0")}:00
                </option>
              ))}
            </select>
          </label>
          {saved ? <span className="text-sm text-emerald-700">Đã lưu</span> : null}
          {failed && preferences ? <span className="text-sm text-rose-700">Chưa lưu được, thử lại nhé.</span> : null}
        </div>
      ) : null}
    </section>
  );
}
