import type {
  QuestionNavigatorItem,
  ReadingLesson,
} from "../../../../types/reading.types";
import type { ReadingStudyData } from "../../../../types/readingStudy.types";

import { expertisePracticeParagraphs } from "./paragraphs";
import {
  expertisePracticeQuestionGroups,
  expertisePracticeQuestions,
} from "./questions";
import { expertisePracticeLexicon } from "./lexicon";
import { expertisePracticePassageMaps } from "./passageMaps";
import { expertisePracticeSentenceBreakdowns } from "./sentenceBreakdowns";
import { expertisePracticeQuestionLanguageHelp } from "./languageHelp";

export const expertisePracticeReadingDemo = {
  testId: "expertise-practice-demo",
  title: "Practice, Talent and the Making of an Expert",
  subtitle: "IELTS Reading · Passage 1 · Advanced Practice Lesson",
  examType: "IELTS",
  skill: "READING",
  status: "PUBLISHED",
  passageNumber: 1,
  estimatedTimeMinutes: 30,
  difficulty: "Band 7.0-8.5",
  topic: "Psychology & Learning",
  source: "Teacher-created Demo",

  mediaLinks: {},

  paragraphs: expertisePracticeParagraphs,
  questions: expertisePracticeQuestions,
  questionGroups: expertisePracticeQuestionGroups,

  questionLanguageHelp: expertisePracticeQuestionLanguageHelp,

  study: {
    lexicon: expertisePracticeLexicon,
    passageMaps: expertisePracticePassageMaps,
    sentenceBreakdowns: expertisePracticeSentenceBreakdowns,
  },
} satisfies ReadingLesson & { study: ReadingStudyData };

// Group-based derivation (one navigator item per group/questionId pair,
// honoring each group's shouldHighlightSingleQuestion) — same pattern as
// urban-noise-demo/index.ts. Matching Sentence Endings' group has
// shouldHighlightSingleQuestion: false, so those items correctly get no
// single-question highlight, unlike a flat per-question derivation would.
export const expertisePracticeNavigatorItems: QuestionNavigatorItem[] =
  expertisePracticeReadingDemo.questionGroups.flatMap((group) =>
    group.questionIds.map((questionId) => ({
      id: questionId,
      targetId: group.targetId,
      highlightQuestionId: group.shouldHighlightSingleQuestion
        ? questionId
        : undefined,
    })),
  );
