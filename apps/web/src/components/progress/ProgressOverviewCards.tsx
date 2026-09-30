import Link from "next/link";
import type { ProgressOverview } from "../../lib/api/progressClient";
import { SKILL_META, formatRelativeTime, formatStudyTime } from "./progressLabels";

function Bar({ value, className }: { value: number; className: string }) {
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
      <div className={`h-full rounded-full ${className}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <dt className="text-xs font-black uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-2xl font-black text-slate-950">{value}</dd>
      {note ? <p className="mt-1 text-xs text-slate-500">{note}</p> : null}
    </div>
  );
}

export function OverallProgress({ overview }: { overview: ProgressOverview }) {
  const { overall } = overview;
  const skills = overall.includedSkills.map((skill) => SKILL_META[skill].label).join(", ");
  // Which skills have questions with right answers comes from the API, so
  // this stays true when another skill starts storing them.
  const scoredSkills = overall.accuracySkills.map((skill) => SKILL_META[skill].label).join(", ");

  return (
    <section aria-labelledby="overall-heading" className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="overall-heading" className="text-sm font-black uppercase tracking-[0.18em] text-cyan-700">
            Tiến độ tổng
          </h2>
          <p className="mt-2 text-5xl font-black tracking-tight text-slate-950">{overall.percentage}%</p>
          <p className="mt-1 text-sm text-slate-600">
            {overall.completedActivities} / {overall.totalActivities} đề đã hoàn thành · {skills}
          </p>
        </div>
        {overall.lastActivityAt ? (
          <p className="text-sm text-slate-500">Hoạt động gần nhất: {formatRelativeTime(overall.lastActivityAt)}</p>
        ) : null}
      </div>
      <div className="mt-4">
        <Bar value={overall.percentage} className="bg-cyan-600" />
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Đã hoàn thành" value={`${overall.completedActivities}`} note={`trên ${overall.totalActivities} đề`} />
        <Stat label="Thời gian học" value={formatStudyTime(overall.studyTimeSeconds)} />
        <Stat label="Câu đã trả lời" value={`${overall.questionsAnswered}`} note={scoredSkills} />
        <Stat
          label="Độ chính xác"
          value={overall.accuracy === null ? "—" : `${overall.accuracy}%`}
          note={overall.accuracy === null ? "Chưa có bài có đáp án" : `Tính trên ${scoredSkills}`}
        />
      </dl>

      {overall.notStoredSkills.includes("READING") ? (
        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          Tiến độ tổng hiện tính trên Listening, Writing và Speaking. Kết quả Reading đang được lưu trên thiết bị của bạn,
          chưa đồng bộ lên tài khoản.
        </p>
      ) : null}
    </section>
  );
}

function SkillCard({
  skill,
  percentage,
  headline,
  children,
  lastActivityAt,
}: {
  skill: keyof typeof SKILL_META;
  percentage: number | null;
  headline: string;
  children: React.ReactNode;
  lastActivityAt: string | null;
}) {
  const meta = SKILL_META[skill];
  return (
    <article className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className={`rounded-full px-3 py-1 text-xs font-black uppercase tracking-wide ${meta.soft} ${meta.text}`}>{meta.label}</h3>
        {percentage !== null ? <span className="text-lg font-black text-slate-950">{percentage}%</span> : null}
      </div>
      <p className="mt-3 text-sm font-bold text-slate-800">{headline}</p>
      {percentage !== null ? (
        <div className="mt-2">
          <Bar value={percentage} className={meta.bar} />
        </div>
      ) : null}
      <dl className="mt-4 space-y-2 text-sm">{children}</dl>
      <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-xs text-slate-500">
        <span>{lastActivityAt ? `Gần nhất: ${formatRelativeTime(lastActivityAt)}` : "Chưa có hoạt động"}</span>
        <Link href={meta.href} className={`font-black ${meta.text} hover:underline`}>
          Luyện tiếp →
        </Link>
      </div>
    </article>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-bold text-slate-900">{value}</dd>
    </div>
  );
}

export function SkillCards({ overview }: { overview: ProgressOverview }) {
  const { reading, listening, writing, speaking } = overview.skills;

  return (
    <section aria-label="Tiến độ theo kỹ năng" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      <SkillCard
        skill="READING"
        percentage={null}
        headline={reading.stored ? `${reading.submissions} bài đã nộp` : "Chưa đồng bộ lên tài khoản"}
        lastActivityAt={reading.lastActivityAt}
      >
        {reading.stored ? (
          <Row label="Bài đã nộp" value={reading.submissions} />
        ) : (
          <p className="text-sm leading-relaxed text-slate-600">
            Kết quả Reading hiện chỉ lưu trên thiết bị bạn dùng để làm bài, nên chưa thể hiện ở đây.
          </p>
        )}
      </SkillCard>

      <SkillCard
        skill="LISTENING"
        percentage={listening.percentage}
        headline={`${listening.completedTests} / ${listening.totalTests} đề đã làm trọn`}
        lastActivityAt={listening.lastActivityAt}
      >
        <Row label="Luyện từng Section" value={`${listening.sectionPractices} lần`} />
        <Row label="Câu đã trả lời" value={listening.questionsAnswered} />
        <Row label="Độ chính xác" value={listening.accuracy === null ? "—" : `${listening.accuracy}%`} />
        {listening.latest ? (
          <Row label="Gần nhất" value={`${listening.latest.score} / ${listening.latest.maxScore}`} />
        ) : null}
        {listening.best ? <Row label="Cao nhất" value={`${listening.best.score} / ${listening.best.maxScore}`} /> : null}
        {listening.bestBandEstimate !== null ? <Row label="Band cao nhất" value={listening.bestBandEstimate} /> : null}
      </SkillCard>

      <SkillCard
        skill="WRITING"
        percentage={writing.percentage}
        headline={`${writing.completedTasks} / ${writing.totalTasks} đề đã nộp`}
        lastActivityAt={writing.lastActivityAt}
      >
        <Row label="Lượt nộp" value={writing.submissions} />
        <Row label="Tổng số từ" value={writing.totalWords.toLocaleString("vi-VN")} />
        {writing.averageWords !== null ? <Row label="Trung bình" value={`${writing.averageWords} từ / bài`} /> : null}
        {writing.latest ? (
          <Row label="Bài gần nhất" value={`Task ${writing.latest.task} · ${writing.latest.wordCount} từ`} />
        ) : null}
      </SkillCard>

      <SkillCard
        skill="SPEAKING"
        percentage={speaking.percentage}
        headline={`${speaking.completedTopics + speaking.completedMockTests} / ${speaking.totalTopics + speaking.totalMockTests} chủ đề & bài thi`}
        lastActivityAt={speaking.lastActivityAt}
      >
        {(["1", "2", "3"] as const).map((part) => (
          <Row key={part} label={`Part ${part}`} value={`${speaking.byPart[part].completed} / ${speaking.byPart[part].total}`} />
        ))}
        <Row label="Full Speaking Test" value={`${speaking.completedMockTests} / ${speaking.totalMockTests}`} />
        <Row label="Tổng thời lượng nói" value={formatStudyTime(speaking.totalSpeakingSeconds)} />
        {speaking.averageSessionSeconds !== null ? (
          <Row label="TB mỗi phiên" value={formatStudyTime(speaking.averageSessionSeconds)} />
        ) : null}
      </SkillCard>
    </section>
  );
}
