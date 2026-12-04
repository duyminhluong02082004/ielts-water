"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getOverview, type Overview } from "../../lib/api/adminClient";
import { AI_LABELS, SKILL_LABELS, formatVnd } from "./adminLabels";
import styles from "./Admin.module.css";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; data: Overview };

const ACCOUNTS: { key: string; label: string }[] = [
  { key: "PLATFORM", label: "Nền tảng (hoa hồng)" },
  { key: "TUTOR", label: "Gia sư" },
  { key: "LEARNER", label: "Học viên" },
];

/** ADM-01 — /admin: the numbers that matter today and the queues that need a person. */
export function AdminOverviewPage() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    void getOverview().then((result) => {
      if (!cancelled) setState(result.ok ? { kind: "ready", data: result.data } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Tổng quan</h1>
      <p className={styles.sub}>Số liệu của toàn hệ thống và những việc đang chờ bạn xử lý.</p>
      {state.kind === "loading" ? <p className={`${styles.muted} mt-6`}>Đang tải…</p> : null}
      {state.kind === "error" ? <p className={styles.error}>Chưa tải được số liệu. Hãy thử lại sau.</p> : null}
      {state.kind === "ready" ? <Ready data={state.data} /> : null}
    </div>
  );
}

function Ready({ data }: { data: Overview }) {
  const q = data.queues;
  const queues: { href: string; label: string; count: number }[] = [
    { href: "/admin/tutors", label: "Hồ sơ gia sư chờ duyệt", count: q.pendingTutorApplications },
    { href: "/admin/disputes", label: "Khiếu nại buổi học đang mở", count: q.openDisputes },
    { href: "/admin/moderation", label: "Báo cáo chờ kiểm duyệt", count: q.pendingReports },
    { href: "/admin/moderation", label: "…trong đó báo cáo về người dùng", count: q.pendingUserReports },
    { href: "/admin/moderation", label: "Báo cáo đã chuyển lên admin", count: q.escalatedReports },
    { href: "/admin/appeals", label: "Khiếu nại tài khoản chờ xử lý", count: q.pendingAppeals },
    { href: "/admin/users?status=suspended", label: "Tài khoản bị khoá tự động, chờ xem lại", count: q.autoSuspendedToReview },
    { href: "/admin/payments", label: "Hoàn tiền thủ công cần làm", count: q.manualRefundsDue },
    { href: "/admin/payments", label: "Khoản tiền chưa khớp đơn", count: q.unappliedPayments },
  ];
  const skills = Object.keys(SKILL_LABELS) as (keyof typeof SKILL_LABELS)[];

  return (
    <>
      <section className={styles.section} aria-label="Việc cần xử lý">
        <h2 className={styles.sectionTitle}>Cần xử lý</h2>
        <div className={`${styles.grid} mt-3`} style={{ gridTemplateColumns: "repeat(auto-fill, minmax(18rem, 1fr))" }}>
          {queues.map((queue) => (
            <Link key={queue.label} href={queue.href} className={styles.queueLink}>
              <span>{queue.label}</span>
              <span className={`${styles.count} ${queue.count > 0 ? styles.countHot : ""}`}>{queue.count}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className={styles.grid}>
        <div className={styles.card}>
          <p className={styles.cardTitle}>Người dùng</p>
          <p className={styles.big}>{data.users.total}</p>
          <div className={styles.line}>
            <span>Mới 7 ngày</span>
            <strong>{data.users.new7Days}</strong>
          </div>
          <div className={styles.line}>
            <span>Hoạt động 7 ngày</span>
            <strong>{data.users.active7Days}</strong>
          </div>
          <div className={styles.line}>
            <span>Đang bị khoá</span>
            <strong>{data.users.suspended}</strong>
          </div>
          <div className={styles.line}>
            <span>Khoá vĩnh viễn</span>
            <strong>{data.users.banned}</strong>
          </div>
        </div>
        <div className={styles.card}>
          <p className={styles.cardTitle}>Gia sư</p>
          <p className={styles.big}>{data.tutors.approved}</p>
          <div className={styles.line}>
            <span>Đã được duyệt</span>
            <strong>{data.tutors.approved}</strong>
          </div>
          <div className={styles.line}>
            <span>Hồ sơ chờ duyệt</span>
            <strong>{data.tutors.pendingApplications}</strong>
          </div>
        </div>
        <div className={styles.card}>
          <p className={styles.cardTitle}>Buổi học</p>
          <p className={styles.big}>{data.bookings.upcoming}</p>
          <div className={styles.line}>
            <span>Sắp diễn ra</span>
            <strong>{data.bookings.upcoming}</strong>
          </div>
          <div className={styles.line}>
            <span>Hoàn thành 30 ngày</span>
            <strong>{data.bookings.completedLast30Days}</strong>
          </div>
        </div>
      </div>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Lượt làm bài theo kỹ năng</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Kỹ năng</th>
                <th>7 ngày</th>
                <th>30 ngày</th>
              </tr>
            </thead>
            <tbody>
              {skills.map((skill) => (
                <tr key={skill}>
                  <td>{SKILL_LABELS[skill]}</td>
                  <td>{data.attempts.last7Days[skill]}</td>
                  <td>{data.attempts.last30Days[skill]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Tiền (từ sổ cái)</h2>
        <p className={styles.sub}>Giao dịch thật và giao dịch thử luôn được tách riêng.</p>
        <div className={styles.twoCol} style={{ marginTop: "0.75rem" }}>
          {(["real", "test"] as const).map((mode) => (
            <div key={mode} className={styles.card}>
              <p className={styles.cardTitle}>{mode === "real" ? "Thật" : "Thử nghiệm (không phải tiền thật)"}</p>
              {ACCOUNTS.map((account) => (
                <div key={account.key} className={styles.line}>
                  <span>{account.label}</span>
                  <strong>{formatVnd(data.money[mode][account.key] ?? 0)}</strong>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Dùng AI trong 7 ngày</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <tbody>
              {(Object.keys(AI_LABELS) as (keyof typeof AI_LABELS)[]).map((type) => (
                <tr key={type}>
                  <td>{AI_LABELS[type]}</td>
                  <td>{data.aiUsage.last7Days[type]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
