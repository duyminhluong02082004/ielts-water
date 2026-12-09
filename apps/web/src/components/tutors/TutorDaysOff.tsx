"use client";

import { useCallback, useEffect, useState } from "react";
import { addDaysOff, listDaysOff, removeDayOff, type DayOff, type Result } from "../../lib/api/tutorsClient";
import styles from "./Tutors.module.css";

const MAX_RANGE_DAYS = 31;
const REASON_MAX = 120;

/** Today's date in Vietnam as YYYY-MM-DD (the calendar the API uses). */
function dateVn(offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() + offsetDays * 86_400_000));
}
const todayVn = () => dateVn(0);
const MAX_AHEAD_DAYS = 90;

/** Every date from `from` to `to` inclusive, or null when the range is backwards or longer than the limit. */
export function expandRange(from: string, to: string): string[] | null {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to || from}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  const count = Math.round((end - start) / 86_400_000) + 1;
  if (count > MAX_RANGE_DAYS) return null;
  return Array.from({ length: count }, (_, index) => new Date(start + index * 86_400_000).toISOString().slice(0, 10));
}

const WEEKDAY_LABELS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function dayLabel(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  const [year, month, day] = date.split("-");
  return `${WEEKDAY_LABELS[parsed.getUTCDay()]}, ${day}/${month}/${year}`;
}

function errorText(result: Extract<Result<unknown>, { ok: false }>): string {
  const details = result.details ?? {};
  switch (result.code) {
    case "DAY_HAS_BOOKINGS": {
      const list = Array.isArray(details.dates) ? (details.dates as { date: string; count: number }[]) : typeof details.date === "string" ? [{ date: details.date, count: Number(details.count ?? 1) }] : [];
      const where = list.length ? list.map((item) => `${dayLabel(item.date)} (${item.count} buổi)`).join("; ") : "ngày này";
      return `Đã có buổi học vào: ${where}. Hãy xử lý trước (huỷ buổi học trong danh sách buổi sắp tới) rồi nghỉ ngày này. Buổi đang chờ thanh toán sẽ tự được giải phóng sau khoảng 15 phút nếu học viên không trả tiền.`;
    }
    case "DAY_ALREADY_OFF":
      return "Một trong các ngày này đã được đặt là ngày nghỉ.";
    case "PAST_DATE":
      return "Không thể đặt ngày nghỉ cho ngày đã qua.";
    case "DATE_TOO_FAR":
      return "Chỉ đặt được ngày nghỉ trong vòng 90 ngày tới.";
    case "TUTOR_NOT_APPROVED":
      return "Hồ sơ tutor của bạn cần được duyệt trước khi đặt ngày nghỉ.";
    case "VALIDATION_FAILED":
      return "Ngày hoặc lý do chưa hợp lệ. Kiểm tra lại giúp mình nhé.";
    default:
      return "Chưa lưu được ngày nghỉ. Hãy thử lại.";
  }
}

/** TUT-05: block whole days off next to the weekly schedule. */
export function TutorDaysOff() {
  const [days, setDays] = useState<DayOff[] | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [notApproved, setNotApproved] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const today = todayVn();
  const maxDate = dateVn(MAX_AHEAD_DAYS);

  const load = useCallback(async () => {
    const result = await listDaysOff();
    if (result.ok) setDays(result.data.days);
    else setDays([]);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void listDaysOff().then((result) => {
      if (cancelled) return;
      if (!result.ok && result.code === "TUTOR_NOT_APPROVED") setNotApproved(true);
      setDays(result.ok ? result.data.days : []);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const add = async () => {
    setMessage(null);
    if (!from) return setMessage({ tone: "error", text: "Hãy chọn ngày nghỉ." });
    if (from < today || (to && to < today)) return setMessage({ tone: "error", text: "Không thể đặt ngày nghỉ cho ngày đã qua." });
    const dates = expandRange(from, to);
    if (!dates) return setMessage({ tone: "error", text: `Khoảng ngày không hợp lệ (tối đa ${MAX_RANGE_DAYS} ngày, ngày kết thúc không trước ngày bắt đầu).` });
    setBusy(true);
    const result = await addDaysOff(dates, reason);
    setBusy(false);
    if (result.ok) {
      setDays(result.data.days);
      setFrom("");
      setTo("");
      setReason("");
      setMessage({ tone: "ok", text: dates.length === 1 ? "Đã đặt ngày nghỉ. Học viên sẽ không thấy giờ trống của ngày này." : `Đã đặt ${dates.length} ngày nghỉ.` });
    } else {
      setMessage({ tone: "error", text: errorText(result) });
    }
  };

  const remove = async (date: string) => {
    if (removing) return;
    setRemoving(true);
    setMessage(null);
    const result = await removeDayOff(date);
    setRemoving(false);
    if (result.ok) {
      setDays(result.data.days);
      setMessage({ tone: "ok", text: "Đã bỏ ngày nghỉ. Giờ dạy của ngày đó mở lại cho học viên." });
    } else if (result.status === 404) {
      await load();
    } else {
      setMessage({ tone: "error", text: "Chưa bỏ được ngày nghỉ. Hãy thử lại." });
      await load();
    }
  };

  if (notApproved) {
    return (
      <section className={styles.profileBody} aria-label="Ngày nghỉ">
        <p className={styles.sectionLabel}>Ngày nghỉ</p>
        <p className={`${styles.notice} mt-3`}>Hồ sơ tutor của bạn cần được duyệt trước khi đặt ngày nghỉ.</p>
      </section>
    );
  }

  return (
    <section className={styles.profileBody} aria-label="Ngày nghỉ">
      <div className={styles.bookHead}>
        <p className={styles.sectionLabel}>Ngày nghỉ</p>
        <span className={styles.hint}>Cả ngày không nhận học viên · tối đa 90 ngày tới</span>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className={styles.field}>
          Từ ngày
          <input className={styles.input} type="date" value={from} min={today} max={maxDate} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label className={styles.field}>
          Đến ngày (không bắt buộc)
          <input className={styles.input} type="date" value={to} min={from || today} max={maxDate} onChange={(event) => setTo(event.target.value)} />
        </label>
        <label className={styles.field} style={{ flex: "1 1 14rem" }}>
          Lý do (chỉ bạn thấy)
          <input className={styles.input} type="text" value={reason} maxLength={REASON_MAX} placeholder="Ví dụ: về quê" onChange={(event) => setReason(event.target.value)} />
        </label>
        <button type="button" className={styles.primary} disabled={busy} onClick={add}>
          {busy ? "Đang lưu…" : "Thêm ngày nghỉ"}
        </button>
      </div>
      {message ? <p className={message.tone === "ok" ? styles.hint : styles.error} role={message.tone === "error" ? "alert" : "status"}>{message.text}</p> : null}
      {days === null ? null : days.length === 0 ? (
        <p className={`${styles.hint} mt-3`}>Chưa có ngày nghỉ nào sắp tới.</p>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-2">
          {days.map((day) => (
            <li key={day.date} className={styles.badge}>
              {dayLabel(day.date)}
              {day.reason ? ` · ${day.reason}` : ""}{" "}
              <button type="button" aria-label={`Bỏ ngày nghỉ ${dayLabel(day.date)}`} disabled={removing} onClick={() => remove(day.date)}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
