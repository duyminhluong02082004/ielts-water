import { getReadingLessonById } from "../../data/reading/reading-lessons";
import {
  formatReadingQuestionType,
  getLessonDistinctQuestionTypes,
  getLessonPassageCount,
  getLessonQuestionCount,
} from "../../lib/reading/lessonSetupUtils";
import { readingTests, type ReadingListingSourceEntry } from "./reading.constants";

// How many actual question-type labels a card shows before collapsing the
// rest into "+N more" — see ReadingTestCard.tsx.
const QUESTION_TYPE_PREVIEW_LIMIT = 3;

export type ReadingListingCard = {
  id: string;
  title: string;
  source: string;
  level: string;
  topic: string;
  estimatedTime: number;
  status: string;
  description: string;
  passages: number;
  questions: number;
  typeCount: number;
  questionTypePreview: string[];
  moreTypeCount: number;
};

function toPreview(labels: string[]) {
  const questionTypePreview = labels.slice(0, QUESTION_TYPE_PREVIEW_LIMIT);

  return {
    questionTypePreview,
    moreTypeCount: labels.length - questionTypePreview.length,
  };
}

function buildCard(
  entry: ReadingListingSourceEntry,
  counts: { passages: number; questions: number; typeLabels: string[] },
): ReadingListingCard {
  const { questionTypePreview, moreTypeCount } = toPreview(counts.typeLabels);

  return {
    id: entry.id,
    title: entry.title,
    source: entry.source,
    level: entry.level,
    topic: entry.topic,
    estimatedTime: entry.estimatedTime,
    status: entry.status,
    description: entry.description,
    passages: counts.passages,
    questions: counts.questions,
    typeCount: counts.typeLabels.length,
    questionTypePreview,
    moreTypeCount,
  };
}

// Reading listing card view model — derives passage/question/type counts
// from the real ReadingLesson data (reading-lessons.ts) for every id that
// has one registered, exactly like the Lesson Start page already does via
// lessonSetupUtils.ts. Only ids with no registered lesson yet ("Coming
// soon" placeholders) fall back to the manually authored placeholder
// estimate in reading.constants.ts, since there is no real data to derive
// from for those.
export function getReadingListingCards(): ReadingListingCard[] {
  return readingTests.map((entry) => {
    const registeredLesson = getReadingLessonById(entry.id)?.lesson;

    if (!registeredLesson) {
      return buildCard(entry, {
        passages: entry.placeholderPassages ?? 0,
        questions: entry.placeholderQuestions ?? 0,
        typeLabels: entry.placeholderQuestionTypes ?? [],
      });
    }

    return buildCard(entry, {
      passages: getLessonPassageCount(registeredLesson),
      questions: getLessonQuestionCount(registeredLesson),
      typeLabels: getLessonDistinctQuestionTypes(registeredLesson).map(
        formatReadingQuestionType,
      ),
    });
  });
}
