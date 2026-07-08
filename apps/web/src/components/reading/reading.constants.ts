export const readingTests = [
  {
    id: "kakapo-test-1",
    title: "The Kākāpō",
    source: "IELTS Reading Lesson 1",
    level: "Band 5.5 - 6.5",
    topic: "Animals & Conservation",
    questionTypes: ["TRUE/FALSE/NOT GIVEN", "Note Completion"],
    passages: 1,
    questions: 39,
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
    questionTypes: [
      "Matching Headings",
      "TRUE/FALSE/NOT GIVEN",
      "Sentence Completion",
      "Short Answer",
    ],
    passages: 1,
    questions: 13,
    estimatedTime: 30,
    status: "Available",
    description:
      "A normal single-passage demo for testing passage-level practice, question grouping and flexible timing.",
  },
  {
    id: "full-reading-test-demo",
    title: "IELTS Reading Full Test Demo",
    source: "Teacher-created Full Test Demo",
    level: "Band 6.0 - 7.5",
    topic: "Mixed Topics",
    questionTypes: [
      "Matching Headings",
      "TRUE/FALSE/NOT GIVEN",
      "Matching Information",
      "Summary Completion",
      "Multiple Choice",
      "YES/NO/NOT GIVEN",
    ],
    passages: 3,
    questions: 40,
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
    questionTypes: ["Matching Information", "Multiple Choice"],
    passages: 1,
    questions: 14,
    estimatedTime: 20,
    status: "Coming soon",
    description:
      "A Study Mode demo focused on academic vocabulary, argument structure and AI-related reading traps.",
  },
  {
    id: "urban-green-spaces",
    title: "Urban Green Spaces",
    source: "Teacher-created Demo",
    level: "Band 6.0 - 7.0",
    topic: "Cities & Environment",
    questionTypes: ["Matching Headings", "Summary Completion"],
    passages: 1,
    questions: 13,
    estimatedTime: 20,
    status: "Coming soon",
    description:
      "A practice lesson for students who struggle with paragraph purpose, paraphrase and environmental vocabulary.",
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