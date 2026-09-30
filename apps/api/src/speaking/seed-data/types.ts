/**
 * Authoring types for the Speaking question bank (src/speaking/seed-data/),
 * seeded into Postgres by scripts/seed-speaking.ts. One file per topic.
 *
 * Content rules (checked by seed-speaking.ts's validator):
 * - Part 1: 4–6 SHORT_ANSWER questions about the learner's own life.
 * - Part 2: exactly one CUE_CARD question with 3–4 cueCardPoints and a
 *   cueCardClosing ("And explain …"); relatedTopicSlug names its Part 3 set.
 * - Part 3: 4–6 DISCUSSION questions, abstract and society-level (not a
 *   rewording of the Part 2 card), each with a discussionFocus;
 *   relatedTopicSlug names the Part 2 card it follows.
 * - Every question has an original sample answer (one sentence per entry)
 *   and vocabulary whose IPA is written /…/.
 * - origin "ORIGINAL" never cites a source.
 */

export type SpeakingDifficulty = "EASY" | "MEDIUM" | "HARD";

export type DiscussionFocus =
  | "EXPLANATION"
  | "OPINION"
  | "COMPARISON"
  | "CAUSE_EFFECT"
  | "PREDICTION"
  | "EXAMPLES";

export type SeedSpeakingVocabulary = {
  word: string;
  ipa: string;
  meaning: string;
  example: string;
  partOfSpeech: string;
  difficulty: SpeakingDifficulty;
};

export type SeedSpeakingQuestion = {
  questionText: string;
  // Part 2 only.
  cueCardPoints?: string[];
  cueCardClosing?: string;
  followUpQuestions?: string[];
  // Part 3 only.
  discussionFocus?: DiscussionFocus;
  // Default to the topic's own values when omitted.
  difficulty?: SpeakingDifficulty;
  estimatedBand?: string;
  // Defaults: Part 1 30s, Part 2 120s, Part 3 60s.
  recommendedSeconds?: number;
  // One sentence per entry.
  sampleAnswer: string[];
  vocabulary: SeedSpeakingVocabulary[];
};

export type SeedSpeakingTopic = {
  slug: string;
  part: 1 | 2 | 3;
  title: string;
  category: string;
  difficulty: SpeakingDifficulty;
  estimatedBand: string;
  description: string;
  relatedTopicSlug?: string;
  usefulExpressions: string[];
  questions: SeedSpeakingQuestion[];
  origin: "ORIGINAL" | "ADAPTED" | "PUBLIC_DOMAIN" | "LICENSED";
  author: string;
  sourceTitle?: string;
  sourceUrl?: string;
  licence?: string;
};

export type SeedSpeakingMockTest = {
  slug: string;
  title: string;
  difficulty: SpeakingDifficulty;
  estimatedBand: string;
  part1TopicSlugs: string[];
  part2TopicSlug: string;
  part3TopicSlug: string;
  origin: "ORIGINAL";
  author: string;
};

export const SPEAKING_AUTHOR = "IELTS Water project (SPK-01)";
