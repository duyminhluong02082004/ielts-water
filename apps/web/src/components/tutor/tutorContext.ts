import type { TutorSkill } from "../../lib/api/tutorClient";

/**
 * Where the learner is, from the URL alone: which skill the tutor should
 * focus on, and whether the mascot should stay out of the way entirely.
 */

// Timed or in-progress work: an exam, a mock test, an essay being written,
// a Speaking answer being recorded. A chat beside them would distract, and
// would be a way to ask for answers mid-test.
const HIDDEN_ROUTES = [
  /^\/reading\/[^/]+\/exam(\/|$)/,
  /^\/listening\/[^/]+\/(exam|mock-test)(\/|$)/,
  /^\/writing\/(?!history$|progress$)[^/]+\/?$/,
  /^\/speaking\/(part-[123]|mock-test|examiner)\/[^/]+/,
];

/** Anything with `get(name)`: URLSearchParams and Next's ReadonlyURLSearchParams both fit. */
export type QueryLike = { get(name: string): string | null };

const READING_EXAM_ROUTE = /^\/reading\/([^/]+)\/exam\/?$/;

/**
 * RD-TUT-01: Reading Practice shares the /exam route with the timed Exam and
 * differs only by `?mode=practice`. Practice shows the tutor (pre-submit
 * context only, no answers); a missing or any other mode stays hidden. That is on purpose even though
 * the page itself treats a missing/uppercase mode as practice: when unsure, no tutor.
 */
export function isReadingPracticePath(pathname: string, query?: QueryLike | null): boolean {
  return READING_EXAM_ROUTE.test(pathname) && query?.get("mode") === "practice";
}

const READING_ATTEMPT_ROUTE = /^\/reading\/[^/]+\/attempts\/[^/]+\/?$/;

/**
 * RD-TUT-02: pages where the Reading QuestionNavigator is fixed to the bottom
 * of the viewport (Practice, and the answer review page), so the owl must
 * ride above it.
 */
export function isReadingNavigatorPage(pathname: string, query?: QueryLike | null): boolean {
  return isReadingPracticePath(pathname, query) || READING_ATTEMPT_ROUTE.test(pathname);
}

export function isTutorHidden(pathname: string, query?: QueryLike | null): boolean {
  if (isReadingPracticePath(pathname, query)) return false;
  return HIDDEN_ROUTES.some((route) => route.test(pathname));
}

export function skillFromPath(pathname: string): TutorSkill | null {
  const first = pathname.split("/")[1];
  if (first === "reading") return "READING";
  if (first === "listening") return "LISTENING";
  if (first === "writing") return "WRITING";
  if (first === "speaking") return "SPEAKING";
  return null;
}

export const GREETING: Record<TutorSkill | "DEFAULT", string> = {
  DEFAULT: "Cần hỗ trợ về IELTS? Hỏi mình nhé 👋",
  READING: "Kẹt ở bài Reading? Hỏi mình nhé 📖",
  LISTENING: "Nghe chưa kịp? Mình giúp bạn 🎧",
  WRITING: "Cần góp ý bài Writing? ✍️",
  SPEAKING: "Luyện Speaking cùng mình nhé 🎤",
};

export const WELCOME: Record<TutorSkill | "DEFAULT", string> = {
  DEFAULT: "Chào bạn! Mình là IELTS AI Tutor. Bạn cần giúp gì về IELTS hôm nay?",
  READING: "Chào bạn! Bạn đang luyện Reading — cứ hỏi mình về cách làm từng dạng câu hỏi hoặc từ vựng trong bài nhé.",
  LISTENING: "Chào bạn! Bạn đang luyện Listening — mình có thể giúp mẹo nghe, bẫy thường gặp và cách ghi đáp án.",
  WRITING: "Chào bạn! Bạn đang luyện Writing — hỏi mình về dàn ý, tiêu chí chấm hay cách sửa câu nhé.",
  SPEAKING: "Chào bạn! Bạn đang luyện Speaking — mình giúp bạn ý tưởng, từ vựng và cách nói trôi chảy hơn.",
};

/** The four skill chips in the chat: each sends a ready-made starter question. */
export const SKILL_STARTERS: { skill: TutorSkill; label: string; question: string }[] = [
  { skill: "READING", label: "Reading", question: "Làm sao phân biệt False và Not Given trong Reading?" },
  { skill: "LISTENING", label: "Listening", question: "Mẹo để không bỏ lỡ đáp án khi làm Listening Part 1?" },
  { skill: "WRITING", label: "Writing", question: "Dàn ý một bài Writing Task 2 dạng Opinion như thế nào?" },
  { skill: "SPEAKING", label: "Speaking", question: "Làm sao nói đủ 2 phút ở Speaking Part 2?" },
];

// ---- AI-06: the lesson or attempt on this page ------------------------------------

export type PageContext = { skill: TutorSkill; lessonSlug?: string; attemptRef?: string };

const seg = "([^/?#]+)";
const PAGE_ROUTES: { pattern: RegExp; build: (match: RegExpExecArray) => PageContext }[] = [
  { pattern: new RegExp(`^/reading/${seg}/(?:study|start)/?$`), build: (m) => ({ skill: "READING", lessonSlug: m[1] }) },
  { pattern: new RegExp(`^/reading/${seg}/attempts/${seg}/?$`), build: (m) => ({ skill: "READING", lessonSlug: m[1], attemptRef: m[2] }) },
  { pattern: new RegExp(`^/listening/${seg}/attempts/${seg}/?$`), build: (m) => ({ skill: "LISTENING", lessonSlug: m[1], attemptRef: m[2] }) },
  { pattern: new RegExp(`^/writing/${seg}/submissions/${seg}/?$`), build: (m) => ({ skill: "WRITING", lessonSlug: m[1], attemptRef: m[2] }) },
  { pattern: new RegExp(`^/writing/${seg}/submissions/?$`), build: (m) => ({ skill: "WRITING", lessonSlug: m[1] }) },
  { pattern: new RegExp(`^/speaking/sessions/${seg}/?$`), build: (m) => ({ skill: "SPEAKING", attemptRef: m[1] }) },
];

/** A malformed %-escape in the URL means no page context rather than a crash. */
function safeDecode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/**
 * Which lesson (and which of the learner's attempts) this page shows. Only a
 * pointer: the server loads the content itself and decides what the tutor may
 * see — answers only for the learner's own submitted attempt.
 */
export function pageContextFromPath(pathname: string, query?: QueryLike | null): PageContext | null {
  // Practice before submission: the lesson only, never an attempt, so the server keeps the answer gate closed.
  const practice = isReadingPracticePath(pathname, query) ? READING_EXAM_ROUTE.exec(pathname) : null;
  if (practice) {
    const lessonSlug = safeDecode(practice[1]);
    return lessonSlug === null ? null : { skill: "READING", lessonSlug };
  }
  for (const route of PAGE_ROUTES) {
    const match = route.pattern.exec(pathname);
    if (match) {
      const context = route.build(match);
      const lessonSlug = context.lessonSlug ? safeDecode(context.lessonSlug) : undefined;
      const attemptRef = context.attemptRef ? safeDecode(context.attemptRef) : undefined;
      if (lessonSlug === null || attemptRef === null) return null;
      return {
        skill: context.skill,
        ...(lessonSlug ? { lessonSlug } : {}),
        ...(attemptRef ? { attemptRef } : {}),
      };
    }
  }
  return null;
}

/** Ready-made questions about the open lesson; with the learner's own attempt they are about their mistakes. */
export function contextStarters(skill: TutorSkill, withAttempt: boolean): string[] {
  if (skill === "READING")
    return withAttempt ? ["Giải thích giúp mình các câu làm sai trong bài này", "Mình nên xem lại câu nào trước?"] : ["Tóm tắt ý chính từng đoạn giúp mình", "Gợi ý cách tìm đáp án câu 1 (đừng nói đáp án nhé)"];
  if (skill === "LISTENING") return withAttempt ? ["Vì sao mình nghe sai các câu này?", "Mình hay mắc bẫy nào trong bài này?"] : ["Bài này có bẫy gì cần chú ý?"];
  if (skill === "WRITING") return withAttempt ? ["Chỉ ra 3 lỗi lớn nhất trong bài của mình", "Làm sao để lên thêm 0.5 band với bài này?"] : ["Gợi ý dàn ý cho đề này", "Những ý chính nên có cho đề này?"];
  return ["Gợi ý ý tưởng trả lời cho chủ đề này", "Từ vựng hay cho chủ đề này"];
}
