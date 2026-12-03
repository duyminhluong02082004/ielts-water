"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { BOOKING_LABELS, cancelBooking, DISPUTE_REASON_LABELS, DISPUTE_STATUS_LABELS, formatVnd, getAvailability, lessonTime, saveAvailability, tutorBookings, tutorEarnings, type Earnings, type TutorBooking, type WeeklySlot } from "../../lib/api/tutorsClient";
import { TutorAvatar } from "./TutorParts";
import styles from "./Tutors.module.css";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const HOURS = Array.from({ length: 17 }, (_, index) => index + 6); // 06:00 … 22:00
const formatMinute = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const key = (weekday: number, hour: number) => `${weekday}:${hour}`;

/**
 * TUT-02 — /tutors/dashboard: what a tutor needs day to day: money in (real
 * and test kept apart), upcoming lessons, and the weekly hours learners can
 * book (one-hour slots on the hour).
 */
export function TutorDashboardPage() {
  const { state: account } = useAccount();
  const signedIn = account.status === "signed-in";
  const [noProfile, setNoProfile] = useState(false);
  const [lessons, setLessons] = useState<TutorBooking[] | null>(null);
  const [money, setMoney] = useState<Earnings | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Slots the hour grid cannot show (not on the hour, or not 60 minutes). They
  // are kept on save and listed so the tutor can see and remove them.
  const [extraSlots, setExtraSlots] = useState<WeeklySlot[]>([]);
  const [timeZone, setTimeZone] = useState("Asia/Ho_Chi_Minh");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const loadLessons = useCallback(async () => {
    const result = await tutorBookings();
    if (result.ok) setLessons(result.data);
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    void Promise.all([getAvailability(), tutorBookings(), tutorEarnings()]).then(([availability, bookings, earnings]) => {
      if (cancelled) return;
      if (!availability.ok && availability.status === 404) {
        setNoProfile(true);
        return;
      }
      if (availability.ok) {
        setTimeZone(availability.data.timeZone);
        const onGrid = (slot: WeeklySlot) => slot.startMinute % 60 === 0 && slot.durationMinutes === 60 && HOURS.includes(slot.startMinute / 60);
        setSelected(new Set(availability.data.slots.filter(onGrid).map((slot) => key(slot.weekday, slot.startMinute / 60))));
        setExtraSlots(availability.data.slots.filter((slot) => !onGrid(slot)));
      }
      if (bookings.ok) setLessons(bookings.data);
      if (earnings.ok) setMoney(earnings.data);
    });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  // A grid cell that overlaps one of the extra slots cannot be ticked (the server refuses overlapping slots).
  const clashingExtra = (weekday: number, hour: number) =>
    extraSlots.find((slot) => slot.weekday === weekday && slot.startMinute < (hour + 1) * 60 && slot.startMinute + slot.durationMinutes > hour * 60);

  const toggle = (weekday: number, hour: number) =>
    setSelected((current) => {
      const next = new Set(current);
      const id = key(weekday, hour);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = async () => {
    setSaving(true);
    const slots: WeeklySlot[] = [
      ...[...selected].map((id) => {
        const [weekday, hour] = id.split(":").map(Number);
        return { weekday, startMinute: hour * 60, durationMinutes: 60 };
      }),
      ...extraSlots,
    ];
    if (slots.length > 40) {
      setSaving(false);
      setMessage({ tone: "error", text: "Tối đa 40 khung giờ mỗi tuần. Hãy bỏ bớt vài khung giờ rồi lưu lại." });
      return;
    }
    const result = await saveAvailability(slots);
    setSaving(false);
    setMessage(result.ok ? { tone: "ok", text: `Đã lưu ${result.data.slots.length} khung giờ dạy mỗi tuần.` } : { tone: "error", text: result.code === "OVERLAPPING_SLOTS" ? "Có hai khung giờ trong cùng một ngày bị trùng nhau. Hãy bỏ bớt một khung giờ trong danh sách “Giờ dạy khác” rồi lưu lại." : "Chưa lưu được lịch." });
  };

  const cancel = async (lesson: TutorBooking) => {
    if (!window.confirm("Huỷ buổi học này? Học viên sẽ được hoàn tiền đầy đủ.")) return;
    const result = await cancelBooking(lesson.id, "Tutor huỷ");
    setMessage(result.ok ? { tone: "ok", text: "Đã huỷ và hoàn tiền cho học viên." } : { tone: "error", text: "Chưa huỷ được." });
    await loadLessons();
  };

  const upcoming = lessons?.filter((lesson) => lesson.status === "CONFIRMED").sort((a, b) => a.startsAt.localeCompare(b.startsAt)) ?? [];
  const recent = lessons?.filter((lesson) => lesson.status === "COMPLETED").slice(0, 10) ?? [];

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={`${styles.container} ${styles.narrow}`}>
          <p className={styles.sectionLabel}>Tutor</p>
          <h1 className={styles.name} style={{ fontSize: "2rem" }}>
            Trang tutor của tôi
          </h1>
          {account.status === "signed-out" ? <p className={`${styles.notice} mt-4`}>Đăng nhập để mở trang tutor.</p> : null}
          {noProfile ? (
            <div className={styles.empty}>
              <span aria-hidden="true">🎓</span>
              <p className={styles.emptyTitle}>Bạn chưa là tutor</p>
              <Link href="/tutors/apply" className={styles.primary}>
                Gửi hồ sơ tutor
              </Link>
            </div>
          ) : null}
          {message ? <p className={`${message.tone === "ok" ? styles.notice : styles.error} mt-4`}>{message.text}</p> : null}

          {money ? (
            <div className={styles.money}>
              <div className={styles.moneyCard}>
                <p className={styles.moneyValue}>{formatVnd(money.availableVnd)}</p>
                <p className={styles.hint}>Có thể rút — buổi học đã xong hơn {money.payoutHoldHours} giờ</p>
              </div>
              <div className={styles.moneyCard}>
                <p className={styles.moneyValue}>{formatVnd(money.heldVnd)}</p>
                <p className={styles.hint}>Đang giữ — tới {money.payoutHoldHours} giờ sau buổi học (để học viên có thể báo sự cố)</p>
              </div>
              <div className={styles.moneyCard}>
                <p className={styles.moneyValue}>{money.upcomingLessons}</p>
                <p className={styles.hint}>Buổi học sắp tới</p>
              </div>
              <div className={styles.moneyCard}>
                <p className={styles.moneyValue}>{100 - money.commissionBps / 100}%</p>
                <p className={styles.hint}>Phần bạn nhận mỗi buổi (phí nền tảng {money.commissionBps / 100}%)</p>
              </div>
              {money.testAvailableVnd || money.testHeldVnd ? (
                <div className={styles.moneyCard} style={{ background: "#fffbeb" }}>
                  <p className={styles.moneyValue}>{formatVnd(money.testAvailableVnd)}</p>
                  <p className={styles.hint}>🧪 Thử nghiệm: có thể rút · đang giữ {formatVnd(money.testHeldVnd)} — không phải tiền thật</p>
                </div>
              ) : null}
            </div>
          ) : null}

          {!noProfile && lessons ? (
            <section className={styles.profileBody}>
              <p className={styles.sectionLabel}>Buổi dạy sắp tới</p>
              {upcoming.length === 0 ? <p className={`${styles.hint} mt-2`}>Chưa có buổi nào. Mở thêm giờ dạy bên dưới để học viên đặt lịch.</p> : null}
              <div className={styles.lessons}>
                {upcoming.map((lesson) => (
                  <article key={lesson.id} className={styles.lesson}>
                    <TutorAvatar person={lesson.learner} />
                    <div className={styles.lessonMain}>
                      <p className={styles.lessonWhen}>{lessonTime(lesson.startsAt)}</p>
                      <p className={styles.hint}>
                        {lesson.learner.displayName} · {BOOKING_LABELS[lesson.status]}
                        {lesson.order ? ` · bạn nhận ${formatVnd(lesson.order.tutorEarningVnd)}` : ""}
                        {lesson.order?.testMode ? " · 🧪 thử nghiệm" : ""}
                      </p>
                      {lesson.note ? <p className={styles.hint}>“{lesson.note}”</p> : null}
                    </div>
                    <button type="button" className={`${styles.secondary} ${styles.danger}`} onClick={() => cancel(lesson)}>
                      Huỷ
                    </button>
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {!noProfile && recent.length ? (
            <section className={styles.profileBody}>
              <p className={styles.sectionLabel}>Buổi đã dạy</p>
              <div className={styles.lessons}>
                {recent.map((lesson) => (
                  <article key={lesson.id} className={styles.lesson}>
                    <TutorAvatar person={lesson.learner} />
                    <div className={styles.lessonMain}>
                      <p className={styles.lessonWhen}>{lessonTime(lesson.startsAt)}</p>
                      <p className={styles.hint}>
                        {lesson.learner.displayName}
                        {lesson.order ? ` · ${lesson.order.status === "REFUNDED" ? "đã hoàn tiền cho học viên" : lesson.order.releasedAt ? `đã nhận ${formatVnd(lesson.order.tutorEarningVnd)}` : `đang giữ ${formatVnd(lesson.order.tutorEarningVnd)}`}` : ""}
                      </p>
                      {lesson.dispute ? (
                        <p className={styles.hint}>
                          <span className={`${styles.badge} ${styles.badgeDispute}`}>🛟 {DISPUTE_REASON_LABELS[lesson.dispute.reason]} · {DISPUTE_STATUS_LABELS[lesson.dispute.status]}</span>
                          {lesson.dispute.resolution ? ` “${lesson.dispute.resolution}”` : ""}
                        </p>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {!noProfile && signedIn ? (
            <section className={styles.profileBody}>
              <div className={styles.bookHead}>
                <p className={styles.sectionLabel}>Giờ dạy hằng tuần</p>
                <span className={styles.hint}>Múi giờ: {timeZone} · mỗi ô là 1 giờ</span>
              </div>
              <div className={styles.week} role="grid" aria-label="Giờ dạy hằng tuần">
                <span />
                {WEEKDAYS.map((day) => (
                  <span key={day} className={styles.weekHead}>
                    {day}
                  </span>
                ))}
                {HOURS.map((hour) => (
                  <div key={hour} style={{ display: "contents" }}>
                    <span className={styles.weekHour}>{String(hour).padStart(2, "0")}:00</span>
                    {WEEKDAYS.map((day, weekday) => (
                      <button
                        key={day}
                        type="button"
                        className={styles.weekCell}
                        aria-pressed={selected.has(key(weekday, hour))}
                        aria-label={`${day} ${hour}:00`}
                        disabled={Boolean(clashingExtra(weekday, hour)) && !selected.has(key(weekday, hour))}
                        title={clashingExtra(weekday, hour) ? "Trùng với một giờ dạy khác bên dưới. Bỏ giờ đó trước nếu muốn chọn ô này." : undefined}
                        onClick={() => toggle(weekday, hour)}
                      />
                    ))}
                  </div>
                ))}
              </div>
              {extraSlots.length > 0 ? (
                <div className="mt-4">
                  <p className={styles.hint}>Giờ dạy khác (không nằm tròn giờ trên lưới), vẫn được giữ khi lưu:</p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {extraSlots.map((slot) => (
                      <li key={`${slot.weekday}:${slot.startMinute}:${slot.durationMinutes}`} className={styles.badge}>
                        {WEEKDAYS[slot.weekday]} {formatMinute(slot.startMinute)}–{formatMinute(slot.startMinute + slot.durationMinutes)}{" "}
                        <button type="button" aria-label={`Bỏ giờ ${WEEKDAYS[slot.weekday]} ${formatMinute(slot.startMinute)}`} onClick={() => setExtraSlots((current) => current.filter((item) => item !== slot))}>
                          ✕
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button type="button" className={styles.primary} disabled={saving} onClick={save}>
                  {saving ? "Đang lưu…" : "Lưu giờ dạy"}
                </button>
                <span className={styles.hint}>{selected.size + extraSlots.length} khung giờ mỗi tuần · học viên đặt được từ 2 giờ trước, trong 2 tuần tới.</span>
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </ProductShell>
  );
}
