import { z } from "zod";

/**
 * Pure rules for the IELTS AI Tutor chat: what the model is told, what it may
 * answer with, and how much conversation it sees. No database, no provider.
 */

export const TUTOR_SKILLS = ["READING", "LISTENING", "WRITING", "SPEAKING"] as const;
export type TutorSkill = (typeof TUTOR_SKILLS)[number];

/** Longest learner message accepted. */
export const MAX_MESSAGE_CHARS = 1_000;
/** How many earlier messages the model sees — enough for follow-ups, bounded for the free quota. */
export const HISTORY_WINDOW = 12;
/** Learner messages per rolling 24 hours. */
export const DAILY_MESSAGE_LIMIT = 40;

export const TutorReplySchema = z.object({
  reply: z.string().min(1).max(4_000),
  suggestions: z.array(z.string().min(1).max(120)).max(3),
});
export type TutorReply = z.infer<typeof TutorReplySchema>;

const SKILL_FOCUS: Record<TutorSkill, string> = {
  READING: "The learner is on the Reading section (passages, True/False/Not Given, Matching Headings, completion tasks).",
  LISTENING: "The learner is on the Listening section (four parts, form/note completion, multiple choice, maps, spelling and numbers).",
  WRITING: "The learner is on the Writing section (Task 1 charts/processes/maps, Task 2 essays, the four Writing criteria).",
  SPEAKING: "The learner is on the Speaking section (Part 1 questions, Part 2 cue cards, Part 3 discussion, fluency and pronunciation).",
};

export const TUTOR_SYSTEM = `You are "IELTS AI Tutor", the friendly owl tutor of IELTS Water, a website where Vietnamese learners practise IELTS Reading, Listening, Writing and Speaking.

How to answer:
- Help with IELTS and English learning: strategies for each question type, band descriptors, grammar, vocabulary, paraphrasing, pronunciation, study plans, and explaining English the learner pastes in.
- Reply in the learner's language: Vietnamese if they write in Vietnamese (the default), English if they write in English. Keep English examples in English.
- Be concise and practical: a short answer first, then at most a few bullet points or steps. Put each bullet on its own line starting with "- " (use a newline before it). Use **bold** sparingly. No tables, no headings, no code blocks.
- Be honest: you cannot see the learner's results, essays or recordings unless they paste them. Never invent their scores, and never present a band you estimate as an official IELTS score.
- If asked about something unrelated to IELTS or learning English, say briefly and kindly that you only help with IELTS and English, and suggest an IELTS topic instead.
- Never write a full essay or speaking answer for the learner to submit as their own; you may show a short example paragraph or sentence to illustrate a point.
- "suggestions": up to 3 short follow-up questions the learner might ask next, in the learner's language.`;

export type HistoryMessage = { role: "USER" | "ASSISTANT"; content: string };

export function buildTutorPrompt(history: HistoryMessage[], message: string, skill: TutorSkill | null): string {
  const recent = history.slice(-HISTORY_WINDOW);
  return [
    skill ? SKILL_FOCUS[skill] : "The learner is browsing the site (not inside one skill).",
    recent.length ? "\nConversation so far:" : "",
    ...recent.map((entry) => `${entry.role === "USER" ? "Learner" : "Tutor"}: ${entry.content}`),
    "",
    `Learner: ${message}`,
  ]
    .filter((line, index) => line !== "" || index > 0)
    .join("\n");
}

/** A conversation title from the opening question: its first few words. */
export function titleFrom(message: string): string {
  const words = message.trim().replace(/\s+/g, " ").split(" ");
  const title = words.slice(0, 8).join(" ");
  return words.length > 8 ? `${title}…` : title;
}
