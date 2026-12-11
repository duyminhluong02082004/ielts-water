"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import {
  getProgressActivity,
  getProgressHistory,
  getProgressOverview,
  type ActivityRange,
  type ProgressActivity,
  type ProgressHistoryItem,
  type ProgressOverview,
  type ProgressSkill,
} from "../../lib/api/progressClient";
import { OverallProgress, SkillCards } from "./ProgressOverviewCards";
import { ActivityChart } from "./ActivityChart";
import { ActivityList } from "./ActivityList";
import { SKILL_META, SKILL_ORDER } from "./progressLabels";
import { GoalPlacementCard } from "../placement/PlacementEntry";
import { WeeklyPlanCard } from "../plan/WeeklyPlanCard";
import { AiCoachCard } from "./AiCoachCard";
import { BandProgressCard } from "./BandProgressCard";

type Load<T> = { kind: "loading" } | { kind: "error" } | { kind: "ready"; data: T };

const RANGES: { value: ActivityRange; label: string }[] = [
  { value: "7d", label: "7 ngày" },
  { value: "30d", label: "30 ngày" },
  { value: "90d", label: "90 ngày" },
  { value: "all", label: "Tất cả" },
];
const HISTORY_PAGE = 20;
const RECENT_COUNT = 5;

export function ProgressPage() {
  const { state: account } = useAccount();

  return (
    <ProductShell>
      <div className="min-h-screen bg-slate-50 text-slate-950">
        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-5">
          <p className="text-sm font-black uppercase tracking-[0.22em] text-cyan-700">IELTS Water Progress</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl md:text-5xl">Tiến độ học tập</h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-slate-600">
            Theo dõi những gì bạn đã luyện, kỹ năng nào đang tiến bộ và các bài bạn vừa làm.
          </p>
          <Link
            href="/progress/insights"
            className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-cyan-600 px-4 py-2.5 text-sm font-black text-white shadow-sm hover:bg-cyan-700"
          >
            Phân tích lỗi sai — bạn hay sai ở đâu? →
          </Link>

          {account.status === "signed-in" ? (
            <div className="mt-6">
              <GoalPlacementCard />
              <div className="mt-4">
                <WeeklyPlanCard />
              </div>
              <div className="mt-4">
                <BandProgressCard />
              </div>
              <div className="mt-4">
                <AiCoachCard />
              </div>
            </div>
          ) : null}

          <div className="mt-8">
            {account.status === "loading" ? <PageSkeleton /> : null}
            {account.status === "signed-out" ? <SignInPrompt /> : null}
            {account.status === "signed-in" ? <Dashboard /> : null}
          </div>
        </section>
      </div>
    </ProductShell>
  );
}

function Dashboard() {
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", []);
  const [overview, setOverview] = useState<Load<ProgressOverview>>({ kind: "loading" });
  const [overviewNonce, setOverviewNonce] = useState(0);

  const [range, setRange] = useState<ActivityRange>("30d");
  const [chartSkill, setChartSkill] = useState<ProgressSkill | null>(null);
  const [activity, setActivity] = useState<Load<ProgressActivity>>({ kind: "loading" });
  const [activityNonce, setActivityNonce] = useState(0);

  const [historySkill, setHistorySkill] = useState<ProgressSkill | null>(null);
  const [history, setHistory] = useState<Load<{ items: ProgressHistoryItem[]; nextCursor: string | null }>>({ kind: "loading" });
  const [historyNonce, setHistoryNonce] = useState(0);
  const [recent, setRecent] = useState<ProgressHistoryItem[] | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getProgressOverview().then((result) => {
      if (!cancelled) setOverview(result.ok ? { kind: "ready", data: result.data } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [overviewNonce]);

  useEffect(() => {
    let cancelled = false;
    void getProgressActivity({ range, skill: chartSkill ?? undefined, timeZone }).then((result) => {
      if (!cancelled) setActivity(result.ok ? { kind: "ready", data: result.data } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [range, chartSkill, timeZone, activityNonce]);

  useEffect(() => {
    let cancelled = false;
    void getProgressHistory({ skill: historySkill ?? undefined, limit: HISTORY_PAGE }).then((result) => {
      if (cancelled) return;
      setHistory(result.ok ? { kind: "ready", data: result.data } : { kind: "error" });
      // "Recent activity" is the first page of the unfiltered history — no
      // separate request for it.
      if (result.ok && historySkill === null) setRecent(result.data.items.slice(0, RECENT_COUNT));
    });
    return () => {
      cancelled = true;
    };
  }, [historySkill, historyNonce]);

  const retryAll = () => {
    setOverview({ kind: "loading" });
    setActivity({ kind: "loading" });
    setHistory({ kind: "loading" });
    setOverviewNonce((value) => value + 1);
    setActivityNonce((value) => value + 1);
    setHistoryNonce((value) => value + 1);
  };

  const loadMore = async () => {
    if (history.kind !== "ready" || !history.data.nextCursor) return;
    setLoadingMore(true);
    const result = await getProgressHistory({ skill: historySkill ?? undefined, cursor: history.data.nextCursor, limit: HISTORY_PAGE });
    setLoadingMore(false);
    if (result.ok) {
      setHistory({ kind: "ready", data: { items: [...history.data.items, ...result.data.items], nextCursor: result.data.nextCursor } });
    }
  };

  if (overview.kind === "loading") return <PageSkeleton />;
  if (overview.kind === "error") return <ErrorPanel onRetry={retryAll} message="Không tải được tiến độ học tập của bạn." />;

  const data = overview.data;
  const hasActivity = data.overall.lastActivityAt !== null;

  return (
    <div className="space-y-8">
      {!hasActivity ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-lg font-black text-slate-950">Bạn chưa có hoạt động học nào.</p>
          <p className="mt-2 text-sm text-slate-600">Bắt đầu bài luyện IELTS đầu tiên — tiến độ sẽ hiện ở đây ngay khi bạn nộp bài.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {(["LISTENING", "WRITING", "SPEAKING", "READING"] as const).map((skill) => (
              <Link
                key={skill}
                href={SKILL_META[skill].href}
                className={`rounded-2xl px-4 py-2 text-sm font-black ${SKILL_META[skill].soft} ${SKILL_META[skill].text} hover:brightness-95`}
              >
                {SKILL_META[skill].label}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <OverallProgress overview={data} />
      <SkillCards overview={data} />

      <section aria-labelledby="chart-heading" className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="chart-heading" className="text-lg font-black text-slate-950">
            Hoạt động theo thời gian
          </h2>
          <Segmented
            label="Khoảng thời gian"
            value={range}
            options={RANGES}
            onChange={(value) => {
              setActivity({ kind: "loading" });
              setRange(value);
            }}
          />
        </div>
        <div className="mt-3">
          <SkillFilter
            value={chartSkill}
            onChange={(value) => {
              setActivity({ kind: "loading" });
              setChartSkill(value);
            }}
          />
        </div>
        <div className="mt-4">
          {activity.kind === "loading" ? <div className="h-56 animate-pulse rounded-2xl bg-slate-100" /> : null}
          {activity.kind === "error" ? (
            <ErrorPanel
              compact
              message="Không tải được biểu đồ."
              onRetry={() => {
                setActivity({ kind: "loading" });
                setActivityNonce((value) => value + 1);
              }}
            />
          ) : null}
          {activity.kind === "ready" ? <ActivityChart activity={activity.data} skill={chartSkill} /> : null}
        </div>
      </section>

      <section aria-labelledby="recent-heading">
        <h2 id="recent-heading" className="mb-3 text-lg font-black text-slate-950">
          Hoạt động gần đây
        </h2>
        {recent === null ? (
          history.kind === "error" ? (
            <ErrorPanel compact message="Không tải được hoạt động gần đây." onRetry={() => setHistoryNonce((value) => value + 1)} />
          ) : (
            <ListSkeleton rows={3} />
          )
        ) : recent.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">Chưa có hoạt động nào.</p>
        ) : (
          <ActivityList items={recent} />
        )}
      </section>

      <section aria-labelledby="history-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="history-heading" className="text-lg font-black text-slate-950">
            Lịch sử
          </h2>
          <SkillFilter
            value={historySkill}
            onChange={(value) => {
              setHistory({ kind: "loading" });
              setHistorySkill(value);
            }}
          />
        </div>
        {history.kind === "loading" ? <ListSkeleton rows={4} /> : null}
        {history.kind === "error" ? (
          <ErrorPanel
            compact
            message="Không tải được lịch sử."
            onRetry={() => {
              setHistory({ kind: "loading" });
              setHistoryNonce((value) => value + 1);
            }}
          />
        ) : null}
        {history.kind === "ready" ? (
          history.data.items.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
              {historySkill === "READING"
                ? "Kết quả Reading chưa được đồng bộ lên tài khoản, nên chưa có lịch sử ở đây."
                : "Chưa có bài nào trong mục này."}
            </p>
          ) : (
            <>
              <ActivityList items={history.data.items} detailed />
              {history.data.nextCursor ? (
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="mt-4 w-full rounded-2xl border border-slate-300 bg-white py-3 text-sm font-black text-slate-700 hover:border-slate-400 disabled:opacity-60"
                >
                  {loadingMore ? "Đang tải…" : "Xem thêm"}
                </button>
              ) : null}
            </>
          )
        ) : null}
      </section>
    </div>
  );
}

function SkillFilter({ value, onChange }: { value: ProgressSkill | null; onChange: (value: ProgressSkill | null) => void }) {
  return (
    <Segmented
      label="Kỹ năng"
      value={value ?? "ALL"}
      options={[{ value: "ALL", label: "Tất cả" }, ...SKILL_ORDER.map((skill) => ({ value: skill, label: SKILL_META[skill].label }))]}
      onChange={(next) => onChange(next === "ALL" ? null : (next as ProgressSkill))}
    />
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-2xl bg-slate-100 p-1">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              if (!active) onChange(option.value);
            }}
            className={`min-h-9 rounded-xl px-3 text-xs font-black transition ${
              active ? "bg-white text-slate-950 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function ErrorPanel({ message, onRetry, compact = false }: { message: string; onRetry: () => void; compact?: boolean }) {
  return (
    <div role="alert" className={`rounded-3xl border border-rose-200 bg-rose-50 text-center ${compact ? "p-5" : "p-8"}`}>
      <p className="text-sm font-bold text-rose-800">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 min-h-11 rounded-2xl border border-rose-300 bg-white px-5 text-sm font-black text-rose-800 hover:bg-rose-100"
      >
        Thử lại
      </button>
    </div>
  );
}

function SignInPrompt() {
  return (
    <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
      <p className="text-base font-bold text-slate-900">Đăng nhập để xem tiến độ học tập của bạn.</p>
      <p className="mt-2 text-sm text-slate-600">Tiến độ được tổng hợp từ những bài đã lưu vào tài khoản.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Link href="/login" className="inline-flex rounded-2xl bg-cyan-600 px-5 py-3 text-sm font-black text-white hover:bg-cyan-700">
          Đăng nhập
        </Link>
        <Link href="/register" className="inline-flex rounded-2xl border border-cyan-600 px-5 py-3 text-sm font-black text-cyan-700 hover:bg-cyan-50">
          Tạo tài khoản
        </Link>
      </div>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Đang tải tiến độ">
      <div className="h-56 animate-pulse rounded-3xl bg-slate-200/70" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-64 animate-pulse rounded-3xl bg-slate-200/70" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-3xl bg-slate-200/70" />
    </div>
  );
}

function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-2" aria-busy="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-20 animate-pulse rounded-2xl bg-slate-200/70" />
      ))}
    </div>
  );
}
