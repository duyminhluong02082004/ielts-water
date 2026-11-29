"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { BOOKING_LABELS, cancelBooking, DISPUTE_STATUS_LABELS, formatVnd, lessonTime, myBookings, type LearnerBooking } from "../../lib/api/tutorsClient";
import { BankTransferPayment } from "./BankTransferPayment";
import { ReportLessonDialog } from "./ReportLessonDialog";
import { ReviewLessonDialog } from "./ReviewLessonDialog";
import { Stars, TutorAvatar } from "./TutorParts";
import styles from "./Tutors.module.css";

const UPCOMING = new Set(["CONFIRMED", "PENDING_PAYMENT"]);

/** TUT-02 — /bookings: the learner's lessons, upcoming first, with paying and cancelling. */
export function MyBookingsPage() {
  const { state: account } = useAccount();
  const signedIn = account.status === "signed-in";
  const [rows, setRows] = useState<LearnerBooking[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState<LearnerBooking | null>(null);
  const [now, setNow] = useState(0);
  const [showTransfer, setShowTransfer] = useState<string | null>(null);
  // PAY-04: payOS sends the learner back here with its own query (cancel=true when they backed out).
  const [returned, setReturned] = useState<{ kind: "paid" | "cancelled"; orderCode: string | null } | null>(null);

  const load = useCallback(async () => {
    const result = await myBookings();
    if (result.ok) setRows(result.data);
    else setFailed(true);
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    void myBookings().then((result) => {
      if (cancelled) return;
      if (result.ok) setRows(result.data);
      else setFailed(true);
    });
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    const first = setTimeout(() => {
      setNow(Date.now());
      const query = new URLSearchParams(window.location.search);
      // The address only says where the learner came from; whether money arrived is decided by the webhook, shown by the list.
      const orderCode = query.get("orderCode");
      if (query.get("cancel") === "true" || query.get("status") === "CANCELLED") setReturned({ kind: "cancelled", orderCode });
      else if (orderCode) setReturned({ kind: "paid", orderCode });
      // Read once: a refresh must not show the banner again.
      if (query.has("orderCode") || query.has("cancel") || query.has("status")) window.history.replaceState(null, "", window.location.pathname);
    }, 0);
    return () => {
      cancelled = true;
      clearInterval(tick);
      clearTimeout(first);
    };
  }, [signedIn]);

  // A real-money checkout that is still waiting for the provider's webhook: look again every few seconds.
  const waiting = rows?.some((row) => row.status === "PENDING_PAYMENT" && !row.paymentInstruction && row.order && !row.order.testMode) ?? false;
  // The order payOS talks about, among the lessons still waiting for money (when the address names one).
  const returnedPending = rows?.some((row) => row.status === "PENDING_PAYMENT" && !row.paymentInstruction && (!returned?.orderCode || row.paymentReference === returned.orderCode)) ?? false;
  useEffect(() => {
    if (!waiting) return;
    const poll = setInterval(() => void load(), 5_000);
    return () => clearInterval(poll);
  }, [waiting, load]);

  const cancel = async (booking: LearnerBooking) => {
    const refunded = booking.status === "CONFIRMED" && new Date(booking.startsAt).getTime() - now >= booking.refundPolicyHours * 3_600_000;
    const question =
      booking.status === "PENDING_PAYMENT"
        ? "Huỷ giữ chỗ này?"
        : refunded
          ? `Huỷ buổi học? Bạn sẽ được hoàn ${booking.order ? formatVnd(booking.order.amountVnd) : "tiền"} đầy đủ.`
          : `Huỷ buổi học? Còn chưa đầy ${booking.refundPolicyHours} giờ nên khoản thanh toán sẽ không được hoàn.`;
    if (!window.confirm(question)) return;
    const result = await cancelBooking(booking.id);
    setMessage(result.ok ? (result.data.refundManual ? "Đã huỷ. Khoản chuyển khoản sẽ được quản trị viên hoàn lại thủ công." : result.data.refund === "FULL" ? "Đã huỷ và hoàn tiền." : "Đã huỷ.") : "Chưa huỷ được. Hãy thử lại.");
    await load();
  };

  const upcoming = rows?.filter((row) => UPCOMING.has(row.status)).sort((a, b) => a.startsAt.localeCompare(b.startsAt)) ?? [];
  const transferBooking = upcoming.find((row) => row.id === showTransfer) ?? null;
  const past = rows?.filter((row) => !UPCOMING.has(row.status)) ?? [];

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={`${styles.container} ${styles.narrow}`}>
          <p className={styles.sectionLabel}>Tutor</p>
          <h1 className={styles.name} style={{ fontSize: "2rem" }}>
            Buổi học của tôi
          </h1>
          {account.status === "signed-out" ? <p className={`${styles.notice} mt-4`}>Đăng nhập để xem buổi học của bạn.</p> : null}
          {failed ? <p className={`${styles.error} mt-4`}>Chưa tải được buổi học.</p> : null}
          {message ? <p className={`${styles.notice} mt-4`}>{message}</p> : null}
          {returned?.kind === "cancelled" && rows ? <p className={`${styles.notice} mt-4`}>
              {returnedPending
                ? "Thanh toán chưa hoàn tất, và lịch học này sẽ không tự được xác nhận. Giờ học vẫn đang được giữ chỗ trong ít phút: hãy bấm “Huỷ” ở buổi học bên dưới rồi đặt lại, hoặc chọn giờ khác."
                : "Thanh toán chưa hoàn tất. Chỗ đã được nhả – bạn có thể đặt lại khi muốn."}
            </p> : null}
          {returned?.kind === "paid" && returnedPending ? <p className={`${styles.notice} mt-4`}>Đang chờ xác nhận thanh toán. Trang sẽ tự cập nhật trong giây lát.</p> : null}

          {rows && rows.length === 0 ? (
            <div className={styles.empty}>
              <span aria-hidden="true">📅</span>
              <p className={styles.emptyTitle}>Bạn chưa đặt buổi học nào</p>
              <Link href="/tutors" className={styles.primary}>
                Tìm tutor
              </Link>
            </div>
          ) : null}

          {upcoming.length ? <h2 className={`${styles.sectionLabel} mt-6`}>Sắp tới</h2> : null}
          <div className={styles.lessons}>
            {upcoming.map((booking) => {
              const holdLeft = booking.order ? Math.max(0, Math.round((new Date(booking.order.expiresAt).getTime() - now) / 60_000)) : 0;
              return (
                <article key={booking.id} className={styles.lesson}>
                  <TutorAvatar person={booking.tutor} />
                  <div className={styles.lessonMain}>
                    <p className={styles.lessonWhen}>{lessonTime(booking.startsAt)}</p>
                    <p className={styles.hint}>
                      {booking.tutor.displayName} · {booking.status === "PENDING_PAYMENT" && booking.paymentInstruction ? "Chờ chuyển khoản" : booking.status === "PENDING_PAYMENT" && booking.order && !booking.order.testMode ? "Chờ xác nhận thanh toán" : BOOKING_LABELS[booking.status]}
                      {booking.order ? ` · ${formatVnd(booking.order.amountVnd)}` : ""}
                      {booking.order?.testMode ? " · 🧪 thử nghiệm" : ""}
                    </p>
                    {booking.status === "PENDING_PAYMENT" && now > 0 ? <p className={styles.hint}>Giữ chỗ thêm khoảng {holdLeft} phút.</p> : null}
                    {booking.status === "PENDING_PAYMENT" && !booking.paymentInstruction && booking.order && !booking.order.testMode ? (
                      <p className={styles.hint}>Nếu bạn vừa thanh toán, đợi một chút – lịch sẽ tự được xác nhận.</p>
                    ) : null}
                  </div>
                  <div className={styles.lessonActions}>
                    {booking.status === "PENDING_PAYMENT" && booking.paymentInstruction ? (
                      <button type="button" className={styles.primary} onClick={() => setShowTransfer(showTransfer === booking.id ? null : booking.id)}>
                        {showTransfer === booking.id ? "Ẩn mã QR" : "Xem mã QR chuyển khoản"}
                      </button>
                    ) : null}
                    {booking.status === "PENDING_PAYMENT" && !booking.paymentInstruction && booking.paymentReference && booking.order?.testMode ? (
                      <Link href={`/payments/test?ref=${encodeURIComponent(booking.paymentReference)}&amount=${booking.order.amountVnd}`} className={styles.primary}>
                        Thanh toán
                      </Link>
                    ) : null}
                    <Link href={`/tutors/${booking.tutor.profileId}`} className={styles.secondary}>
                      Trang tutor
                    </Link>
                    {booking.canDispute ? (
                      <button type="button" className={styles.secondary} onClick={() => setReporting(booking.id)}>
                        Báo cáo sự cố
                      </button>
                    ) : null}
                    {now > 0 && new Date(booking.startsAt).getTime() > now ? (
                      <button type="button" className={`${styles.secondary} ${styles.danger}`} onClick={() => cancel(booking)}>
                        Huỷ
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
          {transferBooking?.paymentInstruction ? (
            <div className="mt-4">
              <BankTransferPayment key={transferBooking.id} bookingId={transferBooking.id} instruction={transferBooking.paymentInstruction} />
            </div>
          ) : null}

          {past.length ? <h2 className={`${styles.sectionLabel} mt-8`}>Đã qua</h2> : null}
          <div className={styles.lessons}>
            {past.map((booking) => (
              <article key={booking.id} className={styles.lesson} style={{ opacity: 0.85 }}>
                <TutorAvatar person={booking.tutor} />
                <div className={styles.lessonMain}>
                  <p className={styles.lessonWhen}>{lessonTime(booking.startsAt)}</p>
                  <p className={styles.hint}>
                    {booking.tutor.displayName} · {BOOKING_LABELS[booking.status]}
                    {booking.order?.status === "REFUNDED" ? " · đã hoàn tiền" : ""}
                  </p>
                  {booking.dispute ? (
                    <p className={styles.hint}>
                      🛟 Báo cáo sự cố: <strong>{DISPUTE_STATUS_LABELS[booking.dispute.status]}</strong>
                      {booking.dispute.resolution ? ` — “${booking.dispute.resolution}”` : ""}
                    </p>
                  ) : null}
                  {booking.review ? (
                    <p className={styles.hint}>
                      Bạn đã đánh giá <Stars value={booking.review.rating} />
                      {booking.review.comment ? ` — “${booking.review.comment}”` : ""}
                    </p>
                  ) : null}
                </div>
                <div className={styles.lessonActions}>
                  {booking.canReview ? (
                    <button type="button" className={styles.primary} onClick={() => setReviewing(booking)}>
                      ★ Đánh giá
                    </button>
                  ) : null}
                  {booking.canDispute ? (
                    <button type="button" className={styles.secondary} onClick={() => setReporting(booking.id)}>
                      Báo cáo sự cố
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
          <p className={`${styles.hint} mt-6`}>
            Huỷ trước {rows?.[0]?.refundPolicyHours ?? 24} giờ được hoàn tiền đầy đủ. Tutor huỷ thì luôn hoàn đủ. Có sự cố trong buổi học (tutor không đến, bị cắt ngắn…)? Báo cáo trong 24 giờ sau buổi
            học — khoản thanh toán cho tutor được giữ tới khi xử lý xong.
          </p>
          {reporting ? (
            <ReportLessonDialog
              bookingId={reporting}
              holdHours={24}
              onClose={() => setReporting(null)}
              onSent={() => {
                setReporting(null);
                setMessage("Đã gửi báo cáo. Đội IELTS Water sẽ xem xét và thông báo cho bạn.");
                void load();
              }}
            />
          ) : null}
          {reviewing ? (
            <ReviewLessonDialog
              bookingId={reviewing.id}
              tutorName={reviewing.tutor.displayName}
              onClose={() => setReviewing(null)}
              onSent={() => {
                setReviewing(null);
                setMessage("Cảm ơn bạn đã đánh giá!");
                void load();
              }}
            />
          ) : null}
        </div>
      </div>
    </ProductShell>
  );
}
