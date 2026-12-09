import type { Href } from "expo-router";
import { api } from "./api";
import { QUESTION_TYPE_LABEL } from "./reading";
import type { SkillId } from "./skills";

/**
 * MOB-16 — the learner's mistake profile (GET /progress/insights, PROG-03) and
 * the unified attempt history (GET /progress/history). Wording and the
 * "how to tell them apart" tips are ported from the website's
 * apps/web/src/components/progress/InsightsPage.tsx and progressLabels.ts.
 */

export type TypeAccuracy = { type: string; answered: number; correct: number; accuracy: number; judged: boolean; weak: boolean };
export type Confusion = { expected: string; chosen: string; count: number };
export type RecurringIssue = { issue: string; type: string; count: number; essays: number; example: { original: string; correction: string } };
export type WritingCriterion = "task" | "coherence" | "lexical" | "grammar";
export type SpeakingCriterion = "fluency" | "lexical" | "grammar";

export type Recommendation =
  | { kind: "question-type"; skill: "READING" | "LISTENING"; type: string; accuracy: number; answered: number }
  | { kind: "confusion"; expected: string; chosen: string; count: number }
  | { kind: "writing-issue"; issue: string; count: number; essays: number }
  | { kind: "writing-criterion"; criterion: WritingCriterion; band: number }
  | { kind: "pronunciation"; words: string[] };

export type MistakeProfile = {
  reading: { answered: number; accuracy: number | null; byType: TypeAccuracy[]; confusions: Confusion[] };
  listening: { answered: number; accuracy: number | null; byType: TypeAccuracy[] };
  writing: {
    essays: number;
    averages: Record<WritingCriterion, number | null>;
    weakest: WritingCriterion | null;
    correctionTypes: { type: string; count: number }[];
    recurringIssues: RecurringIssue[];
  };
  speaking: {
    sessions: number;
    averages: Record<SpeakingCriterion, number | null>;
    weakest: SpeakingCriterion | null;
    wordsScored: number;
    mispronounced: { word: string; count: number }[];
  };
  recommendations: Recommendation[];
};

export const getMistakeProfile = () => api<MistakeProfile>("/progress/insights");

export const WRITING_CRITERIA: Record<WritingCriterion, string> = {
  task: "Task Achievement / Response",
  coherence: "Coherence & Cohesion",
  lexical: "Lexical Resource",
  grammar: "Grammatical Range & Accuracy",
};

export const SPEAKING_CRITERIA: Record<SpeakingCriterion, string> = {
  fluency: "Fluency & Coherence",
  lexical: "Lexical Resource",
  grammar: "Grammatical Range & Accuracy",
};

export const CORRECTION_TYPES: Record<string, string> = {
  grammar: "Ngữ pháp",
  vocabulary: "Từ vựng",
  spelling: "Chính tả",
  punctuation: "Dấu câu",
  cohesion: "Liên kết",
  task: "Đáp ứng đề",
};

/** How to tell the two apart: the confusions learners actually make (web: CONFUSION_TIPS). */
export const CONFUSION_TIPS: Record<string, string> = {
  "FALSE|NOT GIVEN": "FALSE nghĩa là bài đọc nói NGƯỢC LẠI ý trong câu hỏi. NOT GIVEN nghĩa là bài đọc KHÔNG NHẮC TỚI. Tìm câu nói ngược lại trước khi chọn Not Given.",
  "NOT GIVEN|FALSE": "Chỉ chọn FALSE khi tìm được câu nói ngược lại. Nếu bài chỉ không nhắc tới thông tin đó, đáp án là NOT GIVEN.",
  "TRUE|NOT GIVEN": "Câu hỏi thường đã được paraphrase. Tìm câu cùng nghĩa (không cùng từ) trước khi kết luận là không có.",
  "NOT GIVEN|TRUE": "Đừng suy luận thêm: TRUE chỉ khi bài đọc khẳng định đúng điều đó, không phải khi nó 'có vẻ hợp lý'.",
  "TRUE|FALSE": "Kiểm tra lại các từ giới hạn như all, some, always, only — chúng thường quyết định đúng hay sai.",
  "FALSE|TRUE": "Đọc kỹ từ phủ định và từ chỉ mức độ trong bài; một chữ “not” hay “rarely” có thể đảo nghĩa.",
};

export const percent = (value: number) => `${Math.round(value * 100)}%`;

/** Labels come from the app's own QUESTION_TYPE_LABEL, so MULTIPLE_SELECTION reads "Chọn nhiều đáp án" here, not the web's "Multiple Choice (chọn nhiều)". */
/** A friendly name for a question type; an unknown key becomes plain lowercase words, never the raw enum. */
export function questionTypeLabel(type: string): string {
  const known = QUESTION_TYPE_LABEL[type];
  if (known) return known;
  if (type === "MATCHING") return "Matching";
  if (type === "FORM_COMPLETION") return "Form Completion";
  if (type === "NOTE_COMPLETION") return "Note Completion";
  if (type === "MAP_LABELLING") return "Map Labelling";
  const words = type.replace(/_/g, " ").trim().toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Dạng câu khác";
}

export type RecommendationView = { eyebrow: string; title: string; reason: string; href: Href; action: string };

/** Web: describe() in InsightsPage.tsx. */
export function describeRecommendation(item: Recommendation): RecommendationView {
  switch (item.kind) {
    case "question-type":
      return {
        eyebrow: item.skill === "READING" ? "Reading" : "Listening",
        title: `Luyện thêm dạng ${questionTypeLabel(item.type)}`,
        reason: `Gần đây bạn đúng ${percent(item.accuracy)} trong ${item.answered} câu dạng này — thấp nhất trong các dạng bạn đã làm.`,
        href: item.skill === "READING" ? "/reading" : "/listening",
        action: item.skill === "READING" ? "Luyện Reading" : "Luyện Listening",
      };
    case "confusion":
      return {
        eyebrow: "Reading · True/False/Not Given",
        title: `Phân biệt ${item.expected} và ${item.chosen}`,
        reason: `${item.count} lần bạn chọn ${item.chosen} khi đáp án là ${item.expected}. ${CONFUSION_TIPS[`${item.expected}|${item.chosen}`] ?? ""}`.trim(),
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
        title: `Cải thiện ${WRITING_CRITERIA[item.criterion] ?? "tiêu chí yếu nhất"}`,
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
    default:
      return { eyebrow: "Gợi ý", title: "Tiếp tục luyện tập", reason: "Làm thêm vài bài để có gợi ý rõ hơn.", href: "/practice", action: "Mở Luyện tập" };
  }
}

// --- history ---------------------------------------------------------------

export type HistoryKind = "FULL_TEST" | "SECTION" | "TASK" | "PART" | "MOCK_TEST" | "LESSON" | null;

export type HistoryItem = {
  attemptId: string;
  skill: SkillId;
  lessonId: string;
  title: string | null;
  kind: HistoryKind;
  section: number | null;
  task: number | null;
  part: number | null;
  mode: string;
  submittedAt: string;
  timeSpentSeconds: number | null;
  score: number | null;
  maxScore: number | null;
  accuracy: number | null;
  bandEstimate: number | null;
  questionsAnswered: number | null;
  wordCount: number | null;
  recordingCount: number | null;
  speakingSeconds: number | null;
};

export const HISTORY_PAGE = 20;

export const getHistoryPage = (skill: SkillId | null, cursor: string | null) =>
  api<{ items: HistoryItem[]; nextCursor: string | null }>(
    `/progress/history?limit=${HISTORY_PAGE}${skill ? `&skill=${skill}` : ""}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
  );

/**
 * "Vừa xong", "5 phút trước", "Hôm qua", "3 ngày trước", then the date.
 * Ported from formatRelativeTime() in apps/web/src/components/progress/progressLabels.ts.
 */
export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  const diffSeconds = Math.round((now.getTime() - then.getTime()) / 1000);
  if (diffSeconds < 60) return "Vừa xong";
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)} phút trước`;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (then.getTime() >= startOfToday) return `${Math.floor(diffSeconds / 3600)} giờ trước`;
  const days = Math.ceil((startOfToday - then.getTime()) / 86_400_000);
  if (days <= 1) return "Hôm qua";
  if (days < 7) return `${days} ngày trước`;
  return then.toLocaleDateString("vi-VN");
}

/**
 * Web: describeActivity() in progressLabels.ts. Deliberate differences: a
 * FULL_TEST taken in EXAM mode reads "Thi thử cả đề" and a Speaking mock taken
 * with the AI examiner reads "Giám khảo AI" (the web says "Full Speaking Test"
 * for both), matching the labels the app uses elsewhere.
 */
export function describeActivity(item: HistoryItem): string {
  switch (item.kind) {
    case "FULL_TEST":
      return item.mode === "EXAM" ? "Thi thử cả đề" : "Làm trọn đề";
    case "SECTION":
      return `Luyện Section ${item.section}`;
    case "TASK":
      return `Task ${item.task}`;
    case "PART":
      return `Part ${item.part}`;
    case "MOCK_TEST":
      return item.lessonId.startsWith("spk-live-") ? "Giám khảo AI" : "Thi thử Speaking";
    case "LESSON":
      return "Bài Reading";
    default:
      return "Nội dung không còn";
  }
}

/** Web: describeResult() in progressLabels.ts (Reading scores are shown too: the app saves them, the web's Listening-only rule does not apply). */
export function describeResult(item: HistoryItem): string {
  if (item.score !== null && item.maxScore) return `${item.score} / ${item.maxScore} câu đúng`;
  if (item.skill === "WRITING" && item.wordCount !== null) return `Đã nộp · ${item.wordCount} từ`;
  if (item.skill === "SPEAKING") {
    const recordings = item.recordingCount ?? 0;
    return recordings ? `Đã hoàn thành · ${recordings} bản ghi` : "Đã hoàn thành";
  }
  return "Đã hoàn thành";
}

/**
 * Where an attempt opens on the phone. Writing and Speaking have a review
 * screen per attempt. Reading and Listening have none (the website has none for
 * Reading either, and its Listening review page is not on the app yet), so
 * those open the lesson again to practise. Null when the content is gone.
 */
export function attemptHref(item: HistoryItem): { href: Href; label: string } | null {
  if (!item.kind) return null;
  switch (item.skill) {
    case "WRITING":
      return { href: { pathname: "/writing/review/[attemptId]", params: { attemptId: item.attemptId } }, label: "Xem lại →" };
    case "SPEAKING":
      return { href: { pathname: "/speaking/session/[attemptId]", params: { attemptId: item.attemptId } }, label: "Xem lại →" };
    case "LISTENING": {
      const [slug, section] = item.lessonId.split(":section-");
      // A practice-mode FULL_TEST has no section to return to, so "Làm lại" opens section 1.
      if (item.kind === "FULL_TEST" && item.mode === "EXAM") return { href: { pathname: "/listening/exam/[slug]", params: { slug } }, label: "Thi lại →" };
      return {
        href: section ? { pathname: "/listening/[slug]", params: { slug, section } } : { pathname: "/listening/[slug]", params: { slug } },
        label: "Làm lại →",
      };
    }
    case "READING":
      return { href: { pathname: "/reading/[slug]", params: { slug: item.lessonId } }, label: "Làm lại →" };
    default:
      return null;
  }
}
