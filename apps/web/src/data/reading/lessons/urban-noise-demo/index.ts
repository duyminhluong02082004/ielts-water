import type {
  QuestionNavigatorItem,
  ReadingLesson,
} from "../../../../types/reading.types";
import type { ReadingStudyData } from "../../../../types/readingStudy.types";

import { urbanNoiseParagraphs } from "./paragraphs";
import {
  urbanNoiseQuestionGroups,
  urbanNoiseQuestions,
} from "./questions";
import { urbanNoiseLexicon } from "./lexicon";
import { urbanNoisePassageMaps } from "./passageMaps";
import { urbanNoiseSentenceBreakdowns } from "./sentenceBreakdowns";
import { urbanNoiseQuestionLanguageHelp } from "./languageHelp";

export const urbanNoiseReadingDemo = {
  testId: "urban-noise-demo",
  title: "The Psychology of Urban Noise",
  subtitle: "IELTS Reading · Passage 1 · Normal Practice Lesson",
  examType: "IELTS",
  skill: "READING",
  status: "PUBLISHED",
  passageNumber: 1,
  estimatedTimeMinutes: 35,
  difficulty: "Band 6.5-7.5",
  topic: "Psychology & Cities",
  source: "Teacher-created Demo",

  mediaLinks: {},

  paragraphs: urbanNoiseParagraphs,
  questions: urbanNoiseQuestions,
  questionGroups: urbanNoiseQuestionGroups,

  questionLanguageHelp: urbanNoiseQuestionLanguageHelp,

  study: {
    lexicon: urbanNoiseLexicon,
    passageMaps: urbanNoisePassageMaps,
    sentenceBreakdowns: urbanNoiseSentenceBreakdowns,
  },
} satisfies ReadingLesson & { study: ReadingStudyData };

// Group-based derivation (one navigator item per group/questionId pair,
// honoring each group's shouldHighlightSingleQuestion) — same pattern as
// kakapo-demo.ts. Matching Headings' group has
// shouldHighlightSingleQuestion: false, so those items correctly get no
// single-question highlight, unlike a flat per-question derivation would.
export const urbanNoiseNavigatorItems: QuestionNavigatorItem[] =
  urbanNoiseReadingDemo.questionGroups.flatMap((group) =>
    group.questionIds.map((questionId) => ({
      id: questionId,
      targetId: group.targetId,
      highlightQuestionId: group.shouldHighlightSingleQuestion
        ? questionId
        : undefined,
    })),
  );
