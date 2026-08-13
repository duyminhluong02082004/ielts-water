import { getAllReadingLessons } from "../../data/reading/reading-lessons";
import {
  formatReadingQuestionType,
  getLessonDistinctQuestionTypes,
  getLessonPassageCount,
  getLessonQuestionCount,
} from "../../lib/reading/lessonSetupUtils";
import type { ReadingLesson, ReadingLessonStatus, ReadingQuestionType } from "../../types/reading.types";
import {
  comingSoonReadingTests,
  registeredLessonDescriptions,
  type ReadingComingSoonEntry,
} from "./reading.constants";

// How many actual question-type labels a card shows before collapsing the
// rest into "+N more" — see ReadingTestCard.tsx.
const QUESTION_TYPE_PREVIEW_LIMIT = 3;

export type ReadingListingAvailability = "available" | "comingSoon";

export type ReadingListingCard = {
  id: string;
  title: string;
  source: string;
  // Authored lesson difficulty (ReadingLesson.difficulty) — a human
  // judgment call, not empirical or personalized. See Task 07 report.
  difficulty?: string;
  topic: string;
  estimatedTime: number;
  availability: ReadingListingAvailability;
  // Only present for registered lessons — a Coming Soon placeholder has
  // no real ReadingLesson, so there is nothing to report a publication
  // status for.
  publicationStatus?: ReadingLessonStatus;
  description: string;
  passages: number;
  questions: number;
  typeCount: number;
  questionTypePreview: string[];
  moreTypeCount: number;
  // Full (uncapped) canonical type list/labels — used for filtering and
  // search, as opposed to questionTypePreview's capped display slice.
  // Empty for Coming Soon placeholders: their placeholder type names are
  // free text, not canonical ReadingQuestionType values, so they are
  // never guessed into the canonical list (see reading.constants.ts).
  questionTypes: ReadingQuestionType[];
  questionTypeLabels: string[];
};

function toPreview(labels: string[]) {
  const questionTypePreview = labels.slice(0, QUESTION_TYPE_PREVIEW_LIMIT);

  return {
    questionTypePreview,
    moreTypeCount: labels.length - questionTypePreview.length,
  };
}

function buildRegisteredCard(lesson: ReadingLesson): ReadingListingCard {
  const questionTypes = getLessonDistinctQuestionTypes(lesson);
  const questionTypeLabels = questionTypes.map(formatReadingQuestionType);
  const { questionTypePreview, moreTypeCount } = toPreview(questionTypeLabels);

  return {
    id: lesson.testId,
    title: lesson.title,
    source: lesson.source ?? "",
    difficulty: lesson.difficulty,
    topic: lesson.topic ?? "",
    estimatedTime: lesson.estimatedTimeMinutes,
    availability: "available",
    publicationStatus: lesson.status,
    description: registeredLessonDescriptions[lesson.testId] ?? lesson.subtitle,
    passages: getLessonPassageCount(lesson),
    questions: getLessonQuestionCount(lesson),
    typeCount: questionTypeLabels.length,
    questionTypePreview,
    moreTypeCount,
    questionTypes,
    questionTypeLabels,
  };
}

function buildComingSoonCard(entry: ReadingComingSoonEntry): ReadingListingCard {
  const typeLabels = entry.placeholderQuestionTypes ?? [];
  const { questionTypePreview, moreTypeCount } = toPreview(typeLabels);

  return {
    id: entry.id,
    title: entry.title,
    source: entry.source,
    difficulty: entry.difficulty,
    topic: entry.topic,
    estimatedTime: entry.estimatedTime,
    availability: "comingSoon",
    description: entry.description,
    passages: entry.placeholderPassages ?? 0,
    questions: entry.placeholderQuestions ?? 0,
    typeCount: typeLabels.length,
    questionTypePreview,
    moreTypeCount,
    // Deliberately empty — placeholder type names are free text, not
    // canonical ReadingQuestionType values (see comment on the type).
    questionTypes: [],
    questionTypeLabels: typeLabels,
  };
}

// Reading listing card view model — derives every field it can from the
// real ReadingLesson data (reading-lessons.ts) for every registered
// lesson, exactly like the Lesson Start page already does via
// lessonSetupUtils.ts. Only DRAFT/ARCHIVED lessons are excluded (nothing
// currently registered is in either state, but this makes
// ReadingLesson.status meaningfully load-bearing rather than a dead
// field). Coming Soon entries have no registered lesson to derive from,
// so they keep their own manually authored metadata.
export function getReadingListingCards(): ReadingListingCard[] {
  const registeredCards = getAllReadingLessons()
    .filter((bundle) => bundle.lesson.status === "PUBLISHED")
    .map((bundle) => buildRegisteredCard(bundle.lesson));

  const comingSoonCards = comingSoonReadingTests.map(buildComingSoonCard);

  return [...registeredCards, ...comingSoonCards];
}
