"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAccount } from "../auth/AccountProvider";
import { bookSlot, contactInfoText, formatVnd, getSlots, type BookResult, type OpenSlots } from "../../lib/api/tutorsClient";
import { BankTransferPayment } from "./BankTransferPayment";
import styles from "./Tutors.module.css";

const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
const dayLabel = (iso: string) => {
  const text = new Intl.DateTimeFormat("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" }).format(new Date(iso));
  return text.charAt(0).toUpperCase() + text.slice(1);
};
const timeLabel = (iso: string) => new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/**
 * TUT-02 — the open hours of an approved tutor, by day, in the viewer's time;
 * picking one holds it while the learner pays. The price shown is the
 * server's; the hold and the payment happen there too.
 */
export function BookingPanel({ profileId, tutorUserId }: { profileId: string; tutorUserId: string }) {
  const { state: account } = useAccount();
  const [open, setOpen] = useState<OpenSlots | null>(null);
  const [failed, setFailed] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });
  // PAY-03: a bank transfer has no redirect; the payment step is shown here.
  const [transfer, setTransfer] = useState<BookResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getSlots(profileId).then((result) => {
      if (cancelled) return;
      if (result.ok) setOpen(result.data);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const days = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const slot of open?.slots ?? []) groups.set(dayKey(slot.startsAt), [...(groups.get(dayKey(slot.startsAt)) ?? []), slot.startsAt]);
    return [...groups.entries()];
  }, [open]);
  const activeDay = day ?? days[0]?.[0] ?? null;
  const isSelf = account.status === "signed-in" && account.account.id === tutorUserId;

  const confirm = async () => {
    if (!picked) return;
    setState({ kind: "sending" });
    const result = await bookSlot(profileId, picked, note.trim() || undefined);
    if (result.ok) {
      if (result.data.instruction) {
        setTransfer(result.data);
        setState({ kind: "idle" });
      } else if (result.data.redirectUrl) window.location.assign(result.data.redirectUrl);
      return;
    }
    setState({
      kind: "error",
      message:
        result.code === "SLOT_TAKEN" || result.code === "SLOT_UNAVAILABLE"
          ? "Giờ này vừa có người đặt. Hãy chọn giờ khác."
          : result.code === "CONTACT_INFO"
            ? contactInfoText(result.details)
            : result.code === "PAYMENTS_UNAVAILABLE"
              ? "Thanh toán chưa sẵn sàng."
              : result.status === 401
                ? "Hãy đăng nhập để đặt lịch."
                : "Chưa đặt được lịch. Hãy thử lại.",
    });
    if (result.code === "SLOT_TAKEN" || result.code === "SLOT_UNAVAILABLE") {
      setPicked(null);
      const refreshed = await getSlots(profileId);
      if (refreshed.ok) setOpen(refreshed.data);
    }
  };

  if (isSelf) return null;
  if (transfer?.instruction) {
    return (
      <section className={styles.profileBody}>
        <p className={styles.sectionLabel}>Thanh toán buổi học</p>
        <BankTransferPayment bookingId={transfer.bookingId} instruction={transfer.instruction} />
      </section>
    );
  }
  return (
    <section className={styles.profileBody}>
      <div className={styles.bookHead}>
        <p className={styles.sectionLabel}>Đặt lịch học</p>
        {open?.hourlyRateVnd ? (
          <p className={styles.hint}>
            <strong className={styles.rate}>{formatVnd(open.hourlyRateVnd)}</strong> / buổi
          </p>
        ) : null}
      </div>
      {failed ? <p className={styles.error}>Chưa tải được lịch trống.</p> : null}
      {open && !open.paymentsAvailable ? <p className={styles.notice}>Thanh toán trực tuyến chưa sẵn sàng — bạn sẽ đặt được lịch khi IELTS Water mở cổng thanh toán.</p> : null}
      {open && open.paymentsAvailable && days.length === 0 ? <p className={styles.hint}>Tutor chưa mở giờ dạy trong 2 tuần tới.</p> : null}
      {open && open.paymentsAvailable && days.length > 0 ? (
        <>
          <div className={styles.dayRow} role="tablist" aria-label="Ngày">
            {days.map(([key, slots]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeDay === key}
                className={styles.dayChip}
                onClick={() => {
                  setDay(key);
                  setPicked(null);
                }}
              >
                <span>{dayLabel(slots[0])}</span>
                <small>{slots.length} giờ</small>
              </button>
            ))}
          </div>
          <div className={styles.timeGrid}>
            {(days.find(([key]) => key === activeDay)?.[1] ?? []).map((startsAt) => (
              <button key={startsAt} type="button" className={styles.timeChip} aria-pressed={picked === startsAt} onClick={() => setPicked(startsAt)}>
                {timeLabel(startsAt)}
              </button>
            ))}
          </div>
          {picked ? (
            <div className={styles.confirm}>
              <p>
                <strong>
                  {dayLabel(picked)} · {timeLabel(picked)}
                </strong>{" "}
                — {open.hourlyRateVnd ? formatVnd(open.hourlyRateVnd) : ""}
              </p>
              <textarea
                className={styles.textarea}
                style={{ minHeight: "4rem" }}
                maxLength={500}
                placeholder="Bạn muốn tập trung vào gì? (không bắt buộc)"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                aria-label="Ghi chú cho tutor"
              />
              {account.status === "signed-out" ? (
                <Link href="/login" className={styles.primary}>
                  Đăng nhập để đặt lịch
                </Link>
              ) : (
                <button type="button" className={styles.primary} disabled={state.kind === "sending"} onClick={confirm}>
                  {state.kind === "sending" ? "Đang giữ chỗ…" : "Giữ chỗ và thanh toán"}
                </button>
              )}
              <p className={styles.hint}>
                Giờ học được giữ cho bạn trong 15 phút để thanh toán. Huỷ trước 24 giờ được hoàn tiền đầy đủ.
                {open.testMode ? " 🧪 Môi trường phát triển: thanh toán là mô phỏng, không có tiền thật." : ""}
                {!open.testMode && open.paymentsAvailable ? (open.paymentProvider === "sepay" ? " Thanh toán thử nghiệm bằng chuyển khoản thật – chỉ dùng cho mục đích demo." : " Thanh toán thử nghiệm bằng tiền thật – chỉ dùng cho mục đích demo.") : ""}
              </p>
              {state.kind === "error" ? <p className={styles.error}>{state.message}</p> : null}
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
