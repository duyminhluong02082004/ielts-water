"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getOverview, type Overview } from "../../lib/api/adminClient";
import { AI_LABELS, SKILL_LABELS, formatDate, formatVnd } from "./adminLabels";
import { ChartCard, DataTable, GroupedColumns, HorizontalBars, SERIES, TrendArea } from "./AdminCharts";
import styles from "./Admin.module.css";
import dash from "./AdminDashboard.module.css";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; data: Overview };

const ACCOUNTS: { key: string; label: string }[] = [
  { key: "PLATFORM", label: "Nền tảng (hoa hồng)" },
  { key: "TUTOR", label: "Gia sư" },
  { key: "LEARNER", label: "Học viên" },
];

const nf = (n: number) => n.toLocaleString("vi-VN");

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
      {state.kind === "loading" ? (
        <div className={dash.dash} role="status" aria-label="Đang tải số liệu">
          <div className={dash.tiles}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className={dash.skeleton} />
            ))}
          </div>
        </div>
      ) : null}
      {state.kind === "error" ? (
        <div className={dash.state} role="alert">
          Chưa tải được số liệu. Hãy tải lại trang hoặc thử lại sau ít phút.
        </div>
      ) : null}
      {state.kind === "ready" ? <Ready data={state.data} /> : null}
    </div>
  );
}

const ICONS: Record<string, string> = {
  users: "M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 5.2a3 3 0 0 1 0 5.6",
  pulse: "M3 12h4l2.5-6 4 12 2.5-6H21",
  tutor: "M3 9.5 12 5l9 4.5-9 4.5-9-4.5ZM7 12v4.5c0 1 2.2 2.5 5 2.5s5-1.5 5-2.5V12",
  calendar: "M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1ZM4 10h16M8 4v4M16 4v4",
  money: "M12 4v16M16 8.5c0-1.4-1.8-2.5-4-2.5s-4 1.1-4 2.5 1.8 2.3 4 2.8 4 1.4 4 2.8-1.8 2.5-4 2.5-4-1.1-4-2.5",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z",
};

function Tile({ icon, label, value, delta, good, note }: { icon: keyof typeof ICONS; label: string; value: string; delta?: string; good?: boolean; note?: string }) {
  return (
    <div className={dash.tile}>
      <div className={dash.tileTop}>
        <span className={dash.tileIcon} aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d={ICONS[icon]} />
          </svg>
        </span>
        <span className={dash.tileLabel}>{label}</span>
      </div>
      <p className={dash.tileValue}>{value}</p>
      {delta ? <p className={`${dash.tileDelta} ${good ? dash.tileDeltaGood : ""}`}>{delta}</p> : null}
      {note ? <p className={dash.tileNote}>{note}</p> : null}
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
  const hot = queues.filter((item) => item.count > 0);
  const quiet = queues.filter((item) => item.count === 0);

  const skills = Object.keys(SKILL_LABELS) as (keyof typeof SKILL_LABELS)[];
  const skillNames = skills.map((skill) => SKILL_LABELS[skill]);
  const v7 = skills.map((skill) => data.attempts.last7Days[skill]);
  const v30 = skills.map((skill) => data.attempts.last30Days[skill]);
  const attempts30 = v30.reduce((sum, n) => sum + n, 0);

  const aiTypes = (Object.keys(AI_LABELS) as (keyof typeof AI_LABELS)[]).map((type) => ({ name: AI_LABELS[type], value: data.aiUsage.last7Days[type] }));
  const aiRanked = [...aiTypes].sort((a, b) => b.value - a.value);
  const aiTotal = aiTypes.reduce((sum, item) => sum + item.value, 0);

  const days = data.trend?.days ?? [];
  const newUsersTotal = days.reduce((sum, day) => sum + day.newUsers, 0);
  const attemptsTotal = days.reduce((sum, day) => sum + day.attempts, 0);

  const realPlatform = data.money.real.PLATFORM ?? 0;
  const testPlatform = data.money.test.PLATFORM ?? 0;
  // Ledger accounts net to zero, so no total: bars are sized by absolute amount within each (separate) group.
  const moneyMax = { real: Math.max(...ACCOUNTS.map((a) => Math.abs(data.money.real[a.key] ?? 0))), test: Math.max(...ACCOUNTS.map((a) => Math.abs(data.money.test[a.key] ?? 0))) };
  const activeShare = data.users.total > 0 ? Math.round((data.users.active7Days / data.users.total) * 100) : 0;

  return (
    <div className={dash.dash}>
      <section aria-label="Số liệu chính">
        <div className={dash.tiles}>
          <Tile icon="users" label="Người dùng" value={nf(data.users.total)} delta={`+${nf(data.users.new7Days)} trong 7 ngày`} good={data.users.new7Days > 0} />
          <Tile icon="pulse" label="Hoạt động 7 ngày" value={nf(data.users.active7Days)} delta={`${activeShare}% số người dùng`} />
          <Tile icon="tutor" label="Gia sư đã duyệt" value={nf(data.tutors.approved)} delta={`${nf(data.tutors.pendingApplications)} hồ sơ chờ duyệt`} />
          <Tile icon="calendar" label="Buổi học sắp diễn ra" value={nf(data.bookings.upcoming)} delta={`${nf(data.bookings.completedLast30Days)} buổi hoàn thành trong 30 ngày`} />
          <Tile icon="money" label="Doanh thu thật" value={formatVnd(realPlatform)} delta="Hoa hồng nền tảng" note={`Tiền thử nghiệm: ${formatVnd(testPlatform)}`} />
          <Tile icon="spark" label="Lượt dùng AI 7 ngày" value={nf(aiTotal)} delta={aiTotal > 0 ? `Nhiều nhất: ${aiRanked[0].name}` : "Chưa có lượt nào"} />
        </div>
        <p className={dash.footnote}>
          Tài khoản đang bị khoá: <strong>{nf(data.users.suspended)}</strong> · khoá vĩnh viễn: <strong>{nf(data.users.banned)}</strong>
        </p>
      </section>

      <section aria-label="Việc cần xử lý">
        <div className={dash.sectionHead}>
          <h2 className={dash.h2}>Cần xử lý</h2>
          <span className={dash.stamp}>Cập nhật {formatDate(data.generatedAt)}</span>
        </div>
        {hot.length === 0 ? (
          <p className={dash.allClear}>Không có việc nào đang chờ</p>
        ) : (
          <>
            <div className={dash.queueGrid}>
              {hot.map((item) => (
                <Link key={item.label} href={item.href} className={dash.queueHot}>
                  <span>{item.label}</span>
                  <span className={dash.badge} aria-label={`${item.count} việc`}>
                    {nf(item.count)}
                  </span>
                </Link>
              ))}
            </div>
            {quiet.length > 0 ? (
              <div className={dash.queueQuiet}>
                <span>Đang trống:</span>
                {quiet.map((item) => (
                  <Link key={item.label} href={item.href} className={dash.quietLink}>
                    {item.label} · 0
                  </Link>
                ))}
              </div>
            ) : null}
          </>
        )}
      </section>

      <section aria-label="Biểu đồ" className={dash.chartGrid}>
        <div className={dash.wide}>
          <ChartCard
            title="Lượt làm bài theo kỹ năng"
            subtitle="So sánh 7 ngày gần nhất với 30 ngày gần nhất"
            legend={[
              { name: "7 ngày", color: SERIES.blue },
              { name: "30 ngày", color: SERIES.orange },
            ]}
            empty={attempts30 === 0 ? "Chưa có lượt làm bài nào trong 30 ngày qua." : null}
            chart={
              <GroupedColumns
                categories={skillNames}
                series={[
                  { name: "7 ngày", color: SERIES.blue, values: v7 },
                  { name: "30 ngày", color: SERIES.orange, values: v30 },
                ]}
                summary={`Lượt làm bài theo kỹ năng: ${skillNames.map((name, i) => `${name} ${v7[i]} lượt trong 7 ngày, ${v30[i]} lượt trong 30 ngày`).join("; ")}.`}
              />
            }
            table={<DataTable head={["Kỹ năng", "7 ngày", "30 ngày"]} rows={skillNames.map((name, i) => [name, v7[i], v30[i]])} />}
          />
        </div>

        <ChartCard
          title="Người dùng mới mỗi ngày"
          subtitle="14 ngày gần nhất"
          empty={days.length === 0 || newUsersTotal === 0 ? "Chưa có người dùng mới trong 14 ngày qua." : null}
          headline={
            newUsersTotal > 0 ? (
              <p className={dash.headline}>
                <span className={dash.headlineValue}>{nf(newUsersTotal)}</span> người dùng mới trong 14 ngày
              </p>
            ) : null
          }
          chart={<TrendArea days={days.map((d) => ({ date: d.date, value: d.newUsers }))} color={SERIES.blue} name="Người dùng mới" summary={`Người dùng mới mỗi ngày trong 14 ngày qua, tổng ${newUsersTotal}.`} />}
          table={<DataTable head={["Ngày", "Người dùng mới"]} rows={days.map((d) => [d.date.split("-").reverse().join("/"), d.newUsers])} />}
        />

        <ChartCard
          title="Lượt làm bài mỗi ngày"
          subtitle="14 ngày gần nhất, mọi kỹ năng"
          empty={days.length === 0 || attemptsTotal === 0 ? "Chưa có lượt làm bài nào trong 14 ngày qua." : null}
          headline={
            attemptsTotal > 0 ? (
              <p className={dash.headline}>
                <span className={dash.headlineValue}>{nf(attemptsTotal)}</span> lượt làm bài trong 14 ngày
              </p>
            ) : null
          }
          chart={<TrendArea days={days.map((d) => ({ date: d.date, value: d.attempts }))} color={SERIES.aqua} name="Lượt làm bài" summary={`Lượt làm bài mỗi ngày trong 14 ngày qua, tổng ${attemptsTotal}.`} />}
          table={<DataTable head={["Ngày", "Lượt làm bài"]} rows={days.map((d) => [d.date.split("-").reverse().join("/"), d.attempts])} />}
        />

        <ChartCard
          title="Lượt dùng AI theo loại"
          subtitle="7 ngày gần nhất"
          empty={aiTotal === 0 ? "Chưa có lượt dùng AI nào trong 7 ngày qua." : null}
          chart={<HorizontalBars items={aiRanked} color={SERIES.blue} />}
          table={<DataTable head={["Loại", "Lượt"]} rows={aiRanked.map((item) => [item.name, item.value])} />}
        />

        <ChartCard
          title="Tiền trong sổ cái"
          subtitle="Tiền thật và tiền thử nghiệm luôn được tách riêng"
          chart={
            <div className={dash.moneyGrid}>
              {(["real", "test"] as const).map((mode) => (
                <div key={mode} className={dash.moneyBlock}>
                  <p className={dash.moneyTitle}>
                    {mode === "real" ? "Tiền thật" : "Tiền thử nghiệm"}
                    {mode === "test" ? <span className={dash.testTag}>không phải tiền thật</span> : null}
                  </p>
                  <HorizontalBars
                    items={ACCOUNTS.map((account) => ({ name: account.label, value: data.money[mode][account.key] ?? 0 }))}
                    color={mode === "real" ? SERIES.blue : SERIES.muted}
                    format={formatVnd}
                    scaleMax={moneyMax[mode]}
                  />
                </div>
              ))}
              <p className={dash.moneyNote}>Thanh nhạt kèm dấu “−” là số âm: phía chi ra của sổ cái.</p>
            </div>
          }
          table={
            <DataTable
              head={["Tài khoản", "Tiền thật", "Tiền thử nghiệm"]}
              rows={ACCOUNTS.map((account) => [account.label, formatVnd(data.money.real[account.key] ?? 0), formatVnd(data.money.test[account.key] ?? 0)])}
            />
          }
        />
      </section>
    </div>
  );
}
