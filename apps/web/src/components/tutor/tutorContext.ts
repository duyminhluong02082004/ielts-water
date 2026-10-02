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

export function isTutorHidden(pathname: string): boolean {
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
  DEFAULT: "Need help with IELTS? 👋",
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
