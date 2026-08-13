// Presentation-only listing metadata. Deliberately does NOT include
// passages/questions/questionTypes for any id that has a registered
// ReadingLesson in reading-lessons.ts — those facts are derived at render
// time from the real lesson data (see readingListingMetadata.ts) so they
// can never drift out of sync the way they previously did for Kakapo.
//
// The placeholder* fields below exist only for "Coming soon" ids that have
// no lesson data yet to derive from; they are ignored by
// readingListingMetadata.ts for any id present in reading-lessons.ts.
export type ReadingListingSourceEntry = {
  id: string;
  title: string;
  source: string;
  level: string;
  topic: string;
  estimatedTime: number;
  status: string;
  description: string;
  placeholderPassages?: number;
  placeholderQuestions?: number;
  placeholderQuestionTypes?: string[];
};

export const readingTests: ReadingListingSourceEntry[] = [
  {
    id: "kakapo-demo",
    title: "The Kākāpō",
    source: "IELTS Reading Lesson 1",
    level: "Band 5.5 - 6.5",
    topic: "Animals & Conservation",
    estimatedTime: 30,
    status: "Available",
    description:
      "A teacher-curated Reading passage about the kākāpō, with evidence-based explanations, paragraph summaries and vocabulary cards.",
  },
  {
    id: "urban-farming-demo",
    title: "Urban Farming",
    source: "Teacher-created Demo",
    level: "Band 6.0 - 7.0",
    topic: "Cities & Environment",
    estimatedTime: 30,
    status: "Available",
    description:
      "A normal single-passage demo for testing passage-level practice, question grouping and flexible timing.",
  },
  {
    id: "urban-noise-demo",
    title: "The Psychology of Urban Noise",
    source: "Teacher-created Demo",
    level: "Band 6.5 - 7.5",
    topic: "Psychology & Cities",
    estimatedTime: 35,
    status: "Available",
    description:
      "A longer, more IELTS-like single-passage demo on the psychology of noise in cities, with distractor-based Matching Headings, richer academic vocabulary and full Study Mode support.",
  },
  {
    id: "full-reading-test-demo",
    title: "IELTS Reading Full Test Demo",
    source: "Teacher-created Full Test Demo",
    level: "Band 6.0 - 7.5",
    topic: "Mixed Topics",
    estimatedTime: 60,
    status: "Available",
    description:
      "A full 3-passage demo designed to test the IELTS-style setup flow, passage selection and Timed Test behaviour.",
  },
  {
    id: "ai-writing-future",
    title: "AI and the Future of Writing",
    source: "Teacher-created Demo",
    level: "Band 6.5 - 7.5",
    topic: "Technology & Education",
    estimatedTime: 20,
    status: "Coming soon",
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
    level: "Band 6.0 - 7.0",
    topic: "Cities & Environment",
    estimatedTime: 20,
    status: "Coming soon",
    description:
      "A practice lesson for students who struggle with paragraph purpose, paraphrase and environmental vocabulary.",
    placeholderPassages: 1,
    placeholderQuestions: 13,
    placeholderQuestionTypes: ["Matching Headings", "Summary Completion"],
  },
];

export const readingLevels = [
  "All levels",
  "Band 5.5 - 6.5",
  "Band 6.0 - 7.0",
  "Band 6.5 - 7.5",
  "Band 6.0 - 7.5",
];

export const readingTopics = [
  "All topics",
  "Animals & Conservation",
  "Cities & Environment",
  "Psychology & Cities",
  "Technology & Education",
  "Mixed Topics",
];

export const questionTypes = [
  "All question types",
  "TRUE/FALSE/NOT GIVEN",
  "YES/NO/NOT GIVEN",
  "Matching Headings",
  "Matching Information",
  "Sentence Completion",
  "Note Completion",
  "Summary Completion",
  "Multiple Choice",
  "Short Answer",
];