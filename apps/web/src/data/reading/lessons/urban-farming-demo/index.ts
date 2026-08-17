import type {
  QuestionNavigatorItem,
  ReadingLesson,
} from "../../../../types/reading.types";
import type { ReadingStudyData } from "../../../../types/readingStudy.types";

import { urbanFarmingParagraphs } from "./paragraphs";
import {
  urbanFarmingQuestionGroups,
  urbanFarmingQuestions,
} from "./questions";
import { urbanFarmingLexicon } from "./lexicon";
import { urbanFarmingPassageMaps } from "./passageMaps";
import { urbanFarmingSentenceBreakdowns } from "./sentenceBreakdowns";
import { urbanFarmingQuestionLanguageHelp } from "./languageHelp";

export const urbanFarmingReadingDemo = {
  testId: "urban-farming-demo",
  title: "Urban Farming",
  subtitle: "IELTS Reading · Passage 1 · Normal Practice Lesson",
  examType: "IELTS",
  skill: "READING",
  status: "PUBLISHED",
  passageNumber: 1,
  estimatedTimeMinutes: 30,
  difficulty: "Band 6.0-7.0",
  topic: "Cities & Environment",
  source: "Teacher-created Demo",

  mediaLinks: {},

  paragraphs: urbanFarmingParagraphs,
  questions: urbanFarmingQuestions,
  questionGroups: urbanFarmingQuestionGroups,

  questionLanguageHelp: urbanFarmingQuestionLanguageHelp,

  study: {
    lexicon: urbanFarmingLexicon,
    passageMaps: urbanFarmingPassageMaps,
    sentenceBreakdowns: urbanFarmingSentenceBreakdowns,
  },
} satisfies ReadingLesson & { study: ReadingStudyData };

// Same derivation urban-farming-demo.ts used before this folder split — one
// navigator item per question (not per question group), so this is
// deliberately not the group-based flatMap kakapo-demo.ts uses.
export const urbanFarmingNavigatorItems: QuestionNavigatorItem[] =
  urbanFarmingReadingDemo.questions.map((question) => ({
    id: question.id,
    targetId: `question-${question.id}`,
    highlightQuestionId: question.id,
  }));
