import type {
  QuestionLanguageHelpEntry,
  QuestionNavigatorItem,
  ReadingLesson,
  ReadingParagraph,
  ReadingQuestion,
  ReadingQuestionGroup,
} from "../../types/reading.types";
import type {
  LexiconEntry,
  PassageMapItemV2,
  ReadingStudyData,
  SentenceBreakdownV2,
} from "../../types/readingStudy.types";

import { urbanFarmingReadingDemo } from "./lessons/urban-farming-demo";
import { urbanNoiseReadingDemo } from "./lessons/urban-noise-demo";
import { expertisePracticeReadingDemo } from "./lessons/expertise-practice-demo";

// Phase 4 (Batch 5): composes the three standalone, content-locked Passage
// lessons into one monolithic 3-passage/40-question ReadingLesson, which is
// what the existing attempt/draft/scoring architecture expects (see
// readingRouteConfig.ts's getCanUseTimedTest and readingScopeConfig.ts's
// getLessonPassageNumbers, both of which derive passage count/number purely
// from ReadingQuestion.passageNumber / ReadingParagraph.passageNumber — not
// from any lesson-level flag). Source prose/questions/study data stays
// canonical in urban-farming-demo/urban-noise-demo/expertise-practice-demo;
// this module only remaps passage-position and global question identity on
// top of it. Do not hand-copy source content here — if a source lesson's
// content changes, this composition picks it up automatically on next build.

const PASSAGE_ID_OFFSETS = {
  URBAN_FARMING: 0,
  URBAN_NOISE: urbanFarmingReadingDemo.questions.length,
  EXPERTISE: urbanFarmingReadingDemo.questions.length + urbanNoiseReadingDemo.questions.length,
} as const;

function remapParagraphs(
  paragraphs: ReadingParagraph[],
  passageNumber: number,
): ReadingParagraph[] {
  return paragraphs.map((paragraph) => ({
    ...paragraph,
    passageNumber,
  }));
}

function remapQuestions(
  questions: ReadingQuestion[],
  idOffset: number,
  passageNumber: number,
): ReadingQuestion[] {
  return questions.map((question) => ({
    ...question,
    id: question.id + idOffset,
    questionNumber: question.questionNumber + idOffset,
    passageNumber,
  }));
}

function remapGroupTitle(remappedQuestionIds: number[]) {
  const first = remappedQuestionIds[0];
  const last = remappedQuestionIds[remappedQuestionIds.length - 1];

  return first === last ? `Question ${first}` : `Questions ${first}–${last}`;
}

function remapGroup(
  group: ReadingQuestionGroup,
  idOffset: number,
  passageNumber: number,
): ReadingQuestionGroup {
  const questionIds = group.questionIds.map((questionId) => questionId + idOffset);

  const remapped: ReadingQuestionGroup = {
    ...group,
    passageNumber,
    title: remapGroupTitle(questionIds),
    questionIds,
  };

  if (group.items) {
    remapped.items = group.items.map((item) => ({
      ...item,
      questionId: item.questionId + idOffset,
    }));
  }

  if (group.summary) {
    remapped.summary = {
      ...group.summary,
      blanks: group.summary.blanks.map((blank) => ({
        ...blank,
        questionId: blank.questionId + idOffset,
      })),
    };
  }

  return remapped;
}

function remapLanguageHelp(
  entries: QuestionLanguageHelpEntry[],
  idOffset: number,
): QuestionLanguageHelpEntry[] {
  return entries.map((entry) => {
    if (entry.target.scope === "GROUP_OPTION") {
      // groupId is already lesson-namespaced (e.g. "expertise-q7-9") — no
      // questionId on this variant, nothing to remap.
      return entry;
    }

    return {
      ...entry,
      target: {
        ...entry.target,
        questionId: entry.target.questionId + idOffset,
      },
    };
  });
}

function remapLexicon(entries: LexiconEntry[], passageNumber: number): LexiconEntry[] {
  return entries.map((entry) => ({
    ...entry,
    occurrences: entry.occurrences.map((occurrence) => ({
      ...occurrence,
      passageNumber,
    })),
  }));
}

function remapPassageMaps(
  items: PassageMapItemV2[],
  passageNumber: number,
): PassageMapItemV2[] {
  return items.map((item) => ({ ...item, passageNumber }));
}

function remapSentenceBreakdowns(
  items: SentenceBreakdownV2[],
  passageNumber: number,
): SentenceBreakdownV2[] {
  return items.map((item) => ({ ...item, passageNumber }));
}

export const completeIeltsReadingExam = {
  testId: "complete-ielts-reading-exam",
  title: "Complete IELTS Reading Practice Test",
  subtitle: "IELTS Reading · Full Test · 3 Passages · 40 Questions",
  examType: "IELTS",
  skill: "READING",
  status: "PUBLISHED",
  estimatedTimeMinutes: 60,
  difficulty: "Band 6.0-8.5",
  topic: "Mixed Topics",
  source:
    "Composed from Urban Farming, The Psychology of Urban Noise, and Practice, Talent and the Making of an Expert",

  mediaLinks: {},

  paragraphs: [
    ...remapParagraphs(urbanFarmingReadingDemo.paragraphs, 1),
    ...remapParagraphs(urbanNoiseReadingDemo.paragraphs, 2),
    ...remapParagraphs(expertisePracticeReadingDemo.paragraphs, 3),
  ],

  questions: [
    ...remapQuestions(urbanFarmingReadingDemo.questions, PASSAGE_ID_OFFSETS.URBAN_FARMING, 1),
    ...remapQuestions(urbanNoiseReadingDemo.questions, PASSAGE_ID_OFFSETS.URBAN_NOISE, 2),
    ...remapQuestions(expertisePracticeReadingDemo.questions, PASSAGE_ID_OFFSETS.EXPERTISE, 3),
  ],

  questionGroups: [
    ...urbanFarmingReadingDemo.questionGroups.map((group) =>
      remapGroup(group, PASSAGE_ID_OFFSETS.URBAN_FARMING, 1),
    ),
    ...urbanNoiseReadingDemo.questionGroups.map((group) =>
      remapGroup(group, PASSAGE_ID_OFFSETS.URBAN_NOISE, 2),
    ),
    ...expertisePracticeReadingDemo.questionGroups.map((group) =>
      remapGroup(group, PASSAGE_ID_OFFSETS.EXPERTISE, 3),
    ),
  ],

  questionLanguageHelp: [
    ...remapLanguageHelp(
      urbanFarmingReadingDemo.questionLanguageHelp,
      PASSAGE_ID_OFFSETS.URBAN_FARMING,
    ),
    ...remapLanguageHelp(
      urbanNoiseReadingDemo.questionLanguageHelp,
      PASSAGE_ID_OFFSETS.URBAN_NOISE,
    ),
    ...remapLanguageHelp(
      expertisePracticeReadingDemo.questionLanguageHelp,
      PASSAGE_ID_OFFSETS.EXPERTISE,
    ),
  ],

  study: {
    lexicon: [
      ...remapLexicon(urbanFarmingReadingDemo.study.lexicon, 1),
      ...remapLexicon(urbanNoiseReadingDemo.study.lexicon, 2),
      ...remapLexicon(expertisePracticeReadingDemo.study.lexicon, 3),
    ],
    passageMaps: [
      ...remapPassageMaps(urbanFarmingReadingDemo.study.passageMaps, 1),
      ...remapPassageMaps(urbanNoiseReadingDemo.study.passageMaps, 2),
      ...remapPassageMaps(expertisePracticeReadingDemo.study.passageMaps, 3),
    ],
    sentenceBreakdowns: [
      ...remapSentenceBreakdowns(urbanFarmingReadingDemo.study.sentenceBreakdowns, 1),
      ...remapSentenceBreakdowns(urbanNoiseReadingDemo.study.sentenceBreakdowns, 2),
      ...remapSentenceBreakdowns(expertisePracticeReadingDemo.study.sentenceBreakdowns, 3),
    ],
  },
} satisfies ReadingLesson & { study: ReadingStudyData };

// Group-based derivation (one navigator item per group/questionId pair,
// honoring each group's shouldHighlightSingleQuestion) — same pattern as
// urban-noise-demo/expertise-practice-demo, needed here because the
// Matching Sentence Endings group (originally expertise-q7-9, now global
// Q27-29) has shouldHighlightSingleQuestion: false.
export const completeIeltsReadingExamNavigatorItems: QuestionNavigatorItem[] =
  completeIeltsReadingExam.questionGroups.flatMap((group) =>
    group.questionIds.map((questionId) => ({
      id: questionId,
      targetId: group.targetId,
      highlightQuestionId: group.shouldHighlightSingleQuestion
        ? questionId
        : undefined,
    })),
  );
