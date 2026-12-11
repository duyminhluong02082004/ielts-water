"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount } from "../auth/AccountProvider";
import { ProductShell } from "../layout/ProductShell";
import {
  getMistakeProfile,
  type MistakeProfile,
  type MistakeRecommendation,
  type SpeakingCriterionKey,
  type TypeAccuracy,
  type WritingCriterionKey,
} from "../../lib/api/progressClient";
import { practiseTypeHref } from "../../lib/plan/planLabels";

const QUESTION_TYPES: Record<string, string> = {
  TRUE_FALSE_NOT_GIVEN: "True / False / Not Given",
  YES_NO_NOT_GIVEN: "Yes / No / Not Given",
  MATCHING_HEADINGS: "Matching Headings",
  MATCHING_INFORMATION: "Matching Information",
  MATCHING_FEATURES: "Matching Features",
  MATCHING_SENTENCE_ENDINGS: "Matching Sentence Endings",
  MATCHING: "Matching",
  MULTIPLE_CHOICE: "Multiple Choice",
  MULTIPLE_SELECTION: "Multiple Choice (chọn nhiều)",
  SENTENCE_COMPLETION: "Sentence Completion",
  SUMMARY_COMPLETION: "Summary Completion",
  TABLE_COMPLETION: "Table Completion",
  FORM_COMPLETION: "Form Completion",
  NOTE_COMPLETION: "Note Completion",
  FLOW_CHART_COMPLETION: "Flow-chart Completion",
  DIAGRAM_LABELING: "Diagram Labelling",
  MAP_LABELLING: "Map Labelling",
  SHORT_ANSWER: "Short Answer",
};

const WRITING_CRITERIA: Record<WritingCriterionKey, string> = {
  task: "Task Achievement / Response",
  coherence: "Coherence & Cohesion",
  lexical: "Lexical Resource",
  grammar: "Grammatical Range & Accuracy",
};

const SPEAKING_CRITERIA: Record<SpeakingCriterionKey, string> = {
  fluency: "Fluency & Coherence",
  lexical: "Lexical Resource",
  grammar: "Grammatical Range & Accuracy",
};

const CORRECTION_TYPES: Record<string, string> = {
  grammar: "Ngữ pháp",
  vocabulary: "Từ vựng",
  spelling: "Chính tả",
  punctuation: "Dấu câu",
  cohesion: "Liên kết",
  task: "Đáp ứng đề",
};

// How to tell the two apart — the confusions learners actually make.
const CONFUSION_TIPS: Record<string, string> = {
  "FALSE|NOT GIVEN": "FALSE nghĩa là bài đọc nói NGƯỢC LẠI ý trong câu hỏi. NOT GIVEN nghĩa là bài đọc KHÔNG NHẮC TỚI. Tìm câu nói ngược lại trước khi chọn Not Given.",
  "NOT GIVEN|FALSE": "Chỉ chọn FALSE khi tìm được câu nói ngược lại. Nếu bài chỉ không nhắc tới thông tin đó, đáp án là NOT GIVEN.",
  "TRUE|NOT GIVEN": "Câu hỏi thường đã được paraphrase. Tìm câu cùng nghĩa (không cùng từ) trước khi kết luận là không có.",
  "NOT GIVEN|TRUE": "Đừng suy luận thêm: TRUE chỉ khi bài đọc khẳng định đúng điều đó, không phải khi nó 'có vẻ hợp lý'.",
  "TRUE|FALSE": "Kiểm tra lại các từ giới hạn như all, some, always, only — chúng thường quyết định đúng hay sai.",
  "FALSE|TRUE": "Đọc kỹ từ phủ định và từ chỉ mức độ trong bài; một chữ “not” hay “rarely” có thể đảo nghĩa.",
};

const pct = (value: number) => `${Math.round(value * 100)}%`;
const typeLabel = (type: string) => QUESTION_TYPES[type] ?? type.replace(/_/g, " ").toLowerCase();

/**
 * PROG-03 — "Phân tích lỗi sai": the learner's recurring mistakes across
 * skills, from their own submitted work. Every number is a count of
 * something they did; nothing is judged on too little evidence.
 */
export function InsightsPage() {
  const { state: account } = useAccount();

  return (
    <ProductShell>
      <div className="min-h-screen bg-slate-50 text-slate-950">
        <section className="mx-auto max-w-5xl px-4 py-10 sm:px-5">
          <Link href="/progress" className="text-sm font-bold text-cyan-700 hover:underline">
            ← Tiến độ học tập
          </Link>
          <p className="mt-4 text-sm font-black uppercase tracking-[0.22em] text-cyan-700">IELTS Water · Phân tích lỗi sai</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Bạn hay sai ở đâu?</h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">
            Tổng hợp từ chính các bài bạn đã nộp: dạng câu hỏi nào hay sai, lỗi nào lặp lại trong bài viết, từ nào hay phát âm chưa chuẩn — và nên luyện gì tiếp theo.
          </p>
          <div className="mt-8">
            {account.status === "loading" ? <p className="text-sm text-slate-500">Đang tải…</p> : null}
            {account.status === "signed-out" ? (
              <p className="rounded-2xl bg-white p-5 text-sm text-slate-700 ring-1 ring-slate-200">
                <Link href="/login" className="font-bold text-cyan-700 hover:underline">
                  Đăng nhập
                </Link>{" "}
                để xem phân tích lỗi sai của bạn.
              </p>
            ) : null}
            {account.status === "signed-in" ? <Profile /> : null}
          </div>
        </section>
      </div>
    </ProductShell>
  );
}

function Profile() {
  const [state, setState] = useState<{ kind: "loading" } | { kind: "error" } | { kind: "ready"; profile: MistakeProfile }>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    void getMistakeProfile().then((result) => {
      if (!cancelled) setState(result.ok ? { kind: "ready", profile: result.data } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.kind === "loading") return <p className="text-sm text-slate-500">Đang phân tích bài làm của bạn…</p>;
  if (state.kind === "error") return <p className="text-sm text-rose-700">Chưa tải được phân tích. Thử lại sau nhé.</p>;

  const { profile } = state;
  const nothing = profile.reading.answered + profile.listening.answered === 0 && profile.writing.essays === 0 && profile.speaking.sessions === 0;
  if (nothing) {
    return (
      <div className="rounded-3xl bg-white p-6 ring-1 ring-slate-200">
        <h2 className="text-lg font-black">Chưa có gì để phân tích</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Hãy làm vài bài Reading hoặc Listening, nộp một bài Writing có chấm AI, hoặc một phiên Speaking. Phân tích sẽ rõ dần sau 2–3 bài.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Recommendations items={profile.recommendations} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Objective title="Reading" answered={profile.reading.answered} accuracy={profile.reading.accuracy} types={profile.reading.byType} href="/reading" skill="READING" />
        <Objective title="Listening" answered={profile.listening.answered} accuracy={profile.listening.accuracy} types={profile.listening.byType} href="/listening" skill="LISTENING" />
      </div>
      {profile.reading.confusions.length > 0 ? <Confusions items={profile.reading.confusions} /> : null}
      <div className="grid gap-6 lg:grid-cols-2">
        <Writing writing={profile.writing} />
        <Speaking speaking={profile.speaking} />
      </div>
      <p className="text-xs leading-5 text-slate-500">
        Dựa trên tối đa 100 bài Reading/Listening, 50 bài Writing và 50 phiên Speaking gần nhất. Một dạng câu hỏi chỉ được đánh giá khi bạn đã làm ít nhất 5 câu dạng đó.
      </p>
    </div>
  );
}

function Recommendations({ items }: { items: MistakeRecommendation[] }) {
  return (
    <section aria-labelledby="next-practice">
      <h2 id="next-practice" className="text-xl font-black">
        Nên luyện gì tiếp
      </h2>
      {items.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-white p-5 text-sm leading-6 text-slate-600 ring-1 ring-slate-200">
          Chưa thấy điểm yếu nào đủ rõ. Cứ tiếp tục luyện — khi một dạng câu hỏi hay một lỗi lặp lại đủ nhiều, gợi ý sẽ xuất hiện ở đây.
        </p>
      ) : (
        <ol className="mt-3 grid gap-4 md:grid-cols-3">
          {items.map((item, index) => {
            const view = describe(item);
            return (
              <li key={index} className="flex flex-col rounded-3xl border border-cyan-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-black uppercase tracking-[0.18em] text-cyan-700">{view.eyebrow}</span>
                <h3 className="mt-2 text-lg font-black leading-snug">{view.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">{view.reason}</p>
                <Link href={view.href} className="mt-4 self-start rounded-xl bg-cyan-600 px-4 py-2 text-sm font-black text-white hover:bg-cyan-700">
                  {view.action} →
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function describe(item: MistakeRecommendation): { eyebrow: string; title: string; reason: string; href: string; action: string } {
  switch (item.kind) {
    case "question-type":
      return {
        eyebrow: item.skill === "READING" ? "Reading" : "Listening",
        title: `Luyện thêm dạng ${typeLabel(item.type)}`,
        reason: `Gần đây bạn đúng ${pct(item.accuracy)} trong ${item.answered} câu dạng này — thấp nhất trong các dạng bạn đã làm.`,
        // PLAN-02: straight to lessons that have this question type.
        href: practiseTypeHref(item.skill, item.type),
        action: "Luyện dạng này",
      };
    case "confusion":
      return {
        eyebrow: "Reading · True/False/Not Given",
        title: `Phân biệt ${item.expected} và ${item.chosen}`,
        reason: `${item.count} lần bạn chọn ${item.chosen} khi đáp án là ${item.expected}. ${CONFUSION_TIPS[`${item.expected}|${item.chosen}`] ?? ""}`,
        href: "/reading",
        action: "Luyện Reading",
      };
    case "writing-issue":
      return {
        eyebrow: "Writing · Lỗi lặp lại",
        title: `Sửa lỗi “${item.issue}”`,
        reason: `Lỗi này xuất hiện ${item.count} lần trong ${item.essays} bài viết của bạn.`,
        href: "/writing",
        action: "Luyện Writing",
      };
    case "writing-criterion":
      return {
        eyebrow: "Writing",
        title: `Cải thiện ${WRITING_CRITERIA[item.criterion]}`,
        reason: `Band trung bình ${item.band.toFixed(1)} — thấp nhất trong bốn tiêu chí AI chấm bài của bạn.`,
        href: "/writing",
        action: "Luyện Writing",
      };
    case "pronunciation":
      return {
        eyebrow: "Speaking · Phát âm",
        title: "Luyện lại các từ hay phát âm sai",
        reason: `Bạn phát âm chưa chuẩn nhiều lần: ${item.words.join(", ")}.`,
        href: "/speaking",
        action: "Luyện Speaking",
      };
  }
}

function Objective({ title, answered, accuracy, types, href, skill }: { title: string; answered: number; accuracy: number | null; types: TypeAccuracy[]; href: string; skill: "READING" | "LISTENING" }) {
  return (
    <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-black">{title}</h2>
        <span className="text-sm text-slate-500">{answered > 0 && accuracy !== null ? `Đúng ${pct(accuracy)} · ${answered} câu` : "Chưa có bài"}</span>
      </div>
      {types.length === 0 ? (
        <p className="mt-3 text-sm text-slate-600">
          <Link href={href} className="font-bold text-cyan-700 hover:underline">
            Làm một bài {title}
          </Link>{" "}
          để bắt đầu thấy dạng câu nào bạn hay sai.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {types.map((type) => (
            <li key={type.type}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className={`font-bold ${type.weak ? "text-rose-700" : "text-slate-800"}`}>{typeLabel(type.type)}</span>
                <span className="tabular-nums text-slate-500">
                  {type.correct}/{type.answered}
                  {!type.judged ? " · chưa đủ dữ liệu" : ""}
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${!type.judged ? "bg-slate-300" : type.weak ? "bg-rose-500" : type.accuracy >= 0.8 ? "bg-emerald-500" : "bg-cyan-500"}`}
                  style={{ width: `${Math.max(3, type.accuracy * 100)}%` }}
                />
              </div>
              {type.weak ? (
                <Link href={practiseTypeHref(skill, type.type)} className="mt-1.5 inline-flex min-h-9 items-center text-xs font-black text-cyan-700 hover:underline">
                  Luyện dạng này →
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Confusions({ items }: { items: MistakeProfile["reading"]["confusions"] }) {
  return (
    <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
      <h2 className="text-lg font-black">Bạn hay nhầm ở True / False / Not Given</h2>
      <ul className="mt-4 space-y-3">
        {items.slice(0, 4).map((item) => (
          <li key={`${item.expected}|${item.chosen}`} className="rounded-2xl bg-slate-50 p-4 text-sm">
            <p className="font-bold text-slate-900">
              Đáp án <span className="text-emerald-700">{item.expected}</span> nhưng bạn chọn <span className="text-rose-700">{item.chosen}</span> — {item.count} lần
            </p>
            {CONFUSION_TIPS[`${item.expected}|${item.chosen}`] ? <p className="mt-1 leading-6 text-slate-600">{CONFUSION_TIPS[`${item.expected}|${item.chosen}`]}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Bands<K extends string>({ averages, labels, weakest }: { averages: Record<K, number | null>; labels: Record<K, string>; weakest: K | null }) {
  return (
    <ul className="mt-4 space-y-3">
      {(Object.keys(labels) as K[]).map((key) => {
        const band = averages[key];
        return (
          <li key={key}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className={`font-bold ${key === weakest ? "text-rose-700" : "text-slate-800"}`}>
                {labels[key]}
                {key === weakest ? " · yếu nhất" : ""}
              </span>
              <span className="tabular-nums text-slate-500">{band === null ? "—" : band.toFixed(1)}</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className={`h-full rounded-full ${key === weakest ? "bg-rose-500" : "bg-cyan-500"}`} style={{ width: `${band === null ? 0 : (band / 9) * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Writing({ writing }: { writing: MistakeProfile["writing"] }) {
  return (
    <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-black">Writing</h2>
        <span className="text-sm text-slate-500">{writing.essays > 0 ? `${writing.essays} bài có chấm AI` : "Chưa có bài chấm AI"}</span>
      </div>
      {writing.essays === 0 ? (
        <p className="mt-3 text-sm text-slate-600">Nộp một bài Writing và bấm chấm bằng AI để thấy tiêu chí và lỗi lặp lại của bạn.</p>
      ) : (
        <>
          <Bands averages={writing.averages} labels={WRITING_CRITERIA} weakest={writing.weakest} />
          {writing.recurringIssues.length > 0 ? (
            <>
              <h3 className="mt-6 text-sm font-black text-slate-900">Lỗi lặp lại</h3>
              <ul className="mt-2 space-y-2">
                {writing.recurringIssues.map((issue) => (
                  <li key={issue.issue} className="rounded-2xl bg-slate-50 p-3 text-sm">
                    <p className="font-bold text-slate-900">
                      {issue.issue} <span className="font-normal text-slate-500">· {issue.count} lần, {issue.essays} bài</span>
                    </p>
                    <p className="mt-1 text-slate-600">
                      <span className="text-rose-700 line-through">{issue.example.original}</span> → <span className="text-emerald-700">{issue.example.correction}</span>
                    </p>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {writing.correctionTypes.length > 0 ? (
            <div className="mt-5 flex flex-wrap gap-2">
              {writing.correctionTypes.map((entry) => (
                <span key={entry.type} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                  {CORRECTION_TYPES[entry.type] ?? entry.type}: {entry.count}
                </span>
              ))}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

function Speaking({ speaking }: { speaking: MistakeProfile["speaking"] }) {
  const assessed = Object.values(speaking.averages).some((value) => value !== null);
  return (
    <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-black">Speaking</h2>
        <span className="text-sm text-slate-500">{speaking.sessions > 0 ? `${speaking.sessions} phiên` : "Chưa có phiên"}</span>
      </div>
      {speaking.sessions === 0 ? (
        <p className="mt-3 text-sm text-slate-600">Ghi âm một phiên Speaking để thấy những từ bạn hay phát âm chưa chuẩn.</p>
      ) : (
        <>
          {assessed ? (
            <Bands averages={speaking.averages} labels={SPEAKING_CRITERIA} weakest={speaking.weakest} />
          ) : (
            <p className="mt-3 text-sm text-slate-600">Chưa có phiên nào được AI nhận xét — mở một phiên đã nộp và bấm chấm bằng AI.</p>
          )}
          <h3 className="mt-6 text-sm font-black text-slate-900">Từ hay phát âm chưa chuẩn</h3>
          {speaking.mispronounced.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {speaking.mispronounced.map((entry) => (
                <span key={entry.word} className="rounded-full bg-rose-50 px-3 py-1 text-sm font-bold text-rose-800 ring-1 ring-rose-200">
                  {entry.word} <span className="font-normal text-rose-600">×{entry.count}</span>
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-600">
              Chưa có từ nào sai lặp lại{speaking.wordsScored > 0 ? ` trong ${speaking.wordsScored} từ đã chấm` : ""}.
            </p>
          )}
        </>
      )}
    </section>
  );
}
