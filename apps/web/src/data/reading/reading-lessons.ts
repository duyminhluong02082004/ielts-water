import {
  kakapoQuestionNavigatorItems,
  kakapoReadingDemo,
} from "./kakapo-demo";

import {
  urbanFarmingNavigatorItems,
  urbanFarmingReadingDemo,
} from "./lessons/urban-farming-demo";

import {
  urbanNoiseNavigatorItems,
  urbanNoiseReadingDemo,
} from "./lessons/urban-noise-demo";

import {
  expertisePracticeNavigatorItems,
  expertisePracticeReadingDemo,
} from "./lessons/expertise-practice-demo";

import {
  completeIeltsReadingExam,
  completeIeltsReadingExamNavigatorItems,
} from "./complete-ielts-reading-exam";

import {
  fullReadingTestDemo,
  fullReadingTestNavigatorItems,
} from "./full-reading-test-demo";

export const readingLessonBundles = [
  {
    lesson: kakapoReadingDemo,
    navigatorItems: kakapoQuestionNavigatorItems,
  },
  {
    lesson: urbanFarmingReadingDemo,
    navigatorItems: urbanFarmingNavigatorItems,
  },
  {
    lesson: urbanNoiseReadingDemo,
    navigatorItems: urbanNoiseNavigatorItems,
  },
  {
    lesson: expertisePracticeReadingDemo,
    navigatorItems: expertisePracticeNavigatorItems,
  },
  {
    lesson: completeIeltsReadingExam,
    navigatorItems: completeIeltsReadingExamNavigatorItems,
  },
  {
    lesson: fullReadingTestDemo,
    navigatorItems: fullReadingTestNavigatorItems,
  },
] as const;

export type ReadingLessonBundle = (typeof readingLessonBundles)[number];

export type ReadingLessonData = ReadingLessonBundle["lesson"];

export type ReadingLessonNavigatorItems = ReadingLessonBundle["navigatorItems"];

export function getReadingLessonById(testId: string) {
  return (
    readingLessonBundles.find((bundle) => bundle.lesson.testId === testId) ??
    null
  );
}

export function getAllReadingLessons() {
  return readingLessonBundles;
}