// Presentation-only supplementary copy for REGISTERED lessons (a real
// ReadingLesson exists in reading-lessons.ts). Every other card field —
// title, source, topic, difficulty, estimatedTime, publication status,
// passage/question counts, question types — is derived from the
// canonical ReadingLesson via readingListingMetadata.ts. This map exists
// only for the one piece of marketing copy that has no canonical home
// (ReadingLesson has no `description` field). A registered lesson with no
// entry here falls back to lesson.subtitle — see readingListingMetadata.ts.
export const registeredLessonDescriptions: Record<string, string> = {
  "kakapo-demo":
    "A teacher-curated Reading passage about the kākāpō, with evidence-based explanations, paragraph summaries and vocabulary cards.",
  "urban-farming-demo":
    "A normal single-passage demo for testing passage-level practice, question grouping and flexible timing.",
  "urban-noise-demo":
    "A longer, more IELTS-like single-passage demo on the psychology of noise in cities, with distractor-based Matching Headings, richer academic vocabulary and full Study Mode support.",
  "full-reading-test-demo":
    "A full 3-passage demo designed to test the IELTS-style setup flow, passage selection and Timed Test behaviour.",
};

// UNREGISTERED "Coming soon" placeholders — no ReadingLesson exists for
// these ids, so there is nothing canonical to derive from. Every field
// here is manually authored on purpose. These never receive a
// learnerState (see learnerLessonState.ts) and are excluded from the
// Question Type / Topic filter option lists, which are derived only from
// real, registered lesson data.
export type ReadingComingSoonEntry = {
  id: string;
  title: string;
  source: string;
  topic: string;
  difficulty?: string;
  estimatedTime: number;
  description: string;
  placeholderPassages?: number;
  placeholderQuestions?: number;
  placeholderQuestionTypes?: string[];
};

export const comingSoonReadingTests: ReadingComingSoonEntry[] = [
  {
    id: "ai-writing-future",
    title: "AI and the Future of Writing",
    source: "Teacher-created Demo",
    topic: "Technology & Education",
    difficulty: "Band 6.5 - 7.5",
    estimatedTime: 20,
    description:
      "A Study Mode demo focused on academic vocabulary, argument structure and AI-related reading traps.",
    placeholderPassages: 1,
    placeholderQuestions: 14,
    placeholderQuestionTypes: ["Matching Information", "Multiple Choice"],
  },
  {
    id: "urban-green-spaces",
    title: "Urban Green Spaces",
    source: "Teacher-created Demo",
    topic: "Cities & Environment",
    difficulty: "Band 6.0 - 7.0",
    estimatedTime: 20,
    description:
      "A practice lesson for students who struggle with paragraph purpose, paraphrase and environmental vocabulary.",
    placeholderPassages: 1,
    placeholderQuestions: 13,
    placeholderQuestionTypes: ["Matching Headings", "Summary Completion"],
  },
];
