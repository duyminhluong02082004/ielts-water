import type {
  QuestionNavigatorItem,
  ReadingLesson,
  ReadingQuestion,
  ReadingQuestionType,
  RendererType,
} from "../../types/reading.types";
import type { ReadingStudyData } from "../../types/readingStudy.types";

import { convertV26VocabularyToLexiconEntries } from "../../lib/reading-study/v26ReadingDataAdapter";

const kakapoPassageOneV26VocabularySample = [
  {
    id: "v26-kakapo-p1-critically-endangered",
    text: "critically endangered",
    level: "B2-C1",
    type: "adjective phrase",
    ipaUK: "/kritikli in-deyn-juhd/",
    ipaUS: "/kritikli in-deyn-jerd/",
    meaningVi: "cuc ky nguy cap, co nguy co tuyet chung rat cao",
    simpleMeaningEn: "in very serious danger of disappearing forever",
    collocations: ["critically endangered species", "critically endangered bird"],
    synonyms: ["severely threatened", "at risk of extinction"],
    exampleBank: [
      {
        en: "The kakapo is a critically endangered parrot.",
        vi: "Kakapo la mot loai vet cuc ky nguy cap.",
      },
    ],
    passageOccurrences: [{ paragraphId: "full-p1", sentenceId: "full-p1-s1" }],
    transferValue: "transferable",
    source: "passage",
    isAnswerCritical: true,
  },
  {
    id: "v26-kakapo-p1-flightless",
    text: "flightless",
    level: "B2",
    type: "word",
    ipaUK: "/flite-luhs/",
    ipaUS: "/flite-luhs/",
    meaningVi: "khong biet bay",
    simpleMeaningEn: "unable to fly",
    collocations: ["flightless bird", "flightless parrot"],
    synonyms: ["unable to fly"],
    exampleBank: [
      {
        en: "It is the world's only flightless parrot.",
        vi: "No la loai vet khong biet bay duy nhat tren the gioi.",
      },
    ],
    passageOccurrences: [{ paragraphId: "full-p1", sentenceId: "full-p1-s1" }],
    transferValue: "transferable",
    source: "question",
    isAnswerCritical: true,
  },
  {
    id: "v26-kakapo-p1-nocturnal",
    text: "nocturnal",
    level: "C1",
    type: "word",
    ipaUK: "/nok-turn-uhl/",
    ipaUS: "/nok-turn-uhl/",
    meaningVi: "hoat dong ve dem",
    simpleMeaningEn: "active at night",
    collocations: ["nocturnal animal", "nocturnal bird"],
    synonyms: ["night-active"],
    exampleBank: [
      {
        en: "The kakapo is a nocturnal parrot.",
        vi: "Kakapo la mot loai vet hoat dong ve dem.",
      },
    ],
    passageOccurrences: [{ paragraphId: "full-p1", sentenceId: "full-p1-s1" }],
    transferValue: "high",
    source: "passage",
  },
  {
    id: "v26-kakapo-p1-also-known-as",
    text: "also known as",
    level: "B1",
    type: "phrase",
    ipaUK: "/awl-soh nohn az/",
    ipaUS: "/awl-soh nohn az/",
    meaningVi: "con duoc goi la",
    simpleMeaningEn: "used to give another name for something",
    collocations: ["also known as the owl parrot", "also known as"],
    synonyms: ["called", "referred to as"],
    exampleBank: [
      {
        en: "The kakapo is also known as the owl parrot.",
        vi: "Kakapo con duoc goi la vet cu.",
      },
    ],
    passageOccurrences: [{ paragraphId: "full-p1", sentenceId: "full-p1-s2" }],
    transferValue: "transferable",
    source: "passage",
  },
  {
    id: "v26-kakapo-p1-forest-dwelling",
    text: "forest-dwelling",
    level: "C1",
    type: "compound adjective",
    ipaUK: "/for-ist dwel-ing/",
    ipaUS: "/for-ist dwel-ing/",
    meaningVi: "song trong rung",
    simpleMeaningEn: "living in forests",
    collocations: ["forest-dwelling bird", "forest-dwelling species"],
    synonyms: ["forest-living"],
    exampleBank: [
      {
        en: "It is a large, forest-dwelling bird.",
        vi: "No la mot loai chim lon song trong rung.",
      },
    ],
    passageOccurrences: [{ paragraphId: "full-p1", sentenceId: "full-p1-s2" }],
    transferValue: "transferable",
    source: "passage",
  },
  {
    id: "v26-kakapo-p1-predominantly",
    text: "predominantly",
    level: "C1",
    type: "word",
    ipaUK: "/pri-dom-in-uhnt-lee/",
    ipaUS: "/pri-dom-in-uhnt-lee/",
    meaningVi: "chu yeu, phan lon",
    simpleMeaningEn: "mostly; mainly",
    collocations: ["predominantly yellow-green", "predominantly found in"],
    synonyms: ["mainly", "mostly", "largely"],
    exampleBank: [
      {
        en: "It has predominantly yellow-green feathers.",
        vi: "No co bo long chu yeu mau vang xanh.",
      },
    ],
    passageOccurrences: [{ paragraphId: "full-p1", sentenceId: "full-p1-s3" }],
    transferValue: "transferable",
    source: "passage",
  },
  {
    id: "v26-kakapo-p1-reported-lifespan",
    text: "reported lifespan",
    level: "B2-C1",
    type: "noun phrase",
    ipaUK: "/ri-por-tid life-span/",
    ipaUS: "/ri-por-tid life-span/",
    meaningVi: "tuoi tho duoc ghi nhan hoac bao cao",
    simpleMeaningEn: "the length of life that has been recorded or reported",
    collocations: ["reported lifespan", "lifespan of up to 100 years"],
    synonyms: ["recorded lifespan", "reported life expectancy"],
    exampleBank: [
      {
        en: "It has a reported lifespan of up to 100 years.",
        vi: "No co tuoi tho duoc ghi nhan len toi 100 nam.",
      },
    ],
    passageOccurrences: [{ paragraphId: "full-p1", sentenceId: "full-p1-s4" }],
    transferValue: "transferable",
    source: "passage",
    isAnswerCritical: true,
  },
  {
    id: "v26-kakapo-p1-solitary",
    text: "solitary",
    level: "C1",
    type: "word",
    ipaUK: "/sol-uh-tree/",
    ipaUS: "/sol-uh-ter-ee/",
    meaningVi: "song don doc, mot minh",
    simpleMeaningEn: "living or being alone",
    collocations: ["solitary birds", "solitary lifestyle"],
    synonyms: ["alone", "lone"],
    exampleBank: [
      {
        en: "Kakapo are solitary birds.",
        vi: "Kakapo la loai chim song don doc.",
      },
    ],
    passageOccurrences: [{ paragraphId: "full-p1", sentenceId: "full-p1-s5" }],
    transferValue: "transferable",
    source: "passage",
    isAnswerCritical: true,
  },
  {
    id: "v26-kakapo-p1-tend-to",
    text: "tend to",
    level: "B1",
    type: "phrase",
    ipaUK: "/tend too/",
    ipaUS: "/tend too/",
    meaningVi: "co xu huong, thuong",
    simpleMeaningEn: "usually do something or be likely to do something",
    collocations: ["tend to occupy", "tend to live"],
    synonyms: ["usually", "be likely to"],
    exampleBank: [
      {
        en: "They tend to occupy the same home range for many years.",
        vi: "Chung co xu huong chiem cung mot vung song trong nhieu nam.",
      },
    ],
    passageOccurrences: [{ paragraphId: "full-p1", sentenceId: "full-p1-s5" }],
    transferValue: "transferable",
    source: "passage",
  },
  {
    id: "v26-kakapo-p1-forage",
    text: "forage",
    level: "C1",
    type: "word",
    ipaUK: "/for-ij/",
    ipaUS: "/for-ij/",
    meaningVi: "kiem an, tim thuc an",
    simpleMeaningEn: "search for food",
    collocations: ["forage on the ground", "forage for food"],
    synonyms: ["search for food", "look for food"],
    exampleBank: [
      {
        en: "They forage on the ground and climb into trees.",
        vi: "Chung kiem an tren mat dat va treo len cay.",
      },
    ],
    passageOccurrences: [{ paragraphId: "full-p1", sentenceId: "full-p1-s6" }],
    transferValue: "transferable",
    source: "question",
    isAnswerCritical: true,
  },
];

const kakapoPassageOneLexicon = convertV26VocabularyToLexiconEntries(
  kakapoPassageOneV26VocabularySample,
  1,
);
const fullTestQuestions: ReadingQuestion[] = Array.from(
  { length: 40 },
  (_, index) => {
  const questionNumber = index + 1;

  const passageNumber =
    questionNumber <= 13 ? 1 : questionNumber <= 26 ? 2 : 3;

  const questionType: ReadingQuestionType =
    questionNumber <= 5
      ? "MATCHING_HEADINGS"
      : questionNumber <= 13
        ? "TRUE_FALSE_NOT_GIVEN"
        : questionNumber <= 20
          ? "MATCHING_INFORMATION"
          : questionNumber <= 26
            ? "SENTENCE_COMPLETION"
            : questionNumber <= 32
              ? "MULTIPLE_CHOICE"
              : "YES_NO_NOT_GIVEN";

const rendererType: RendererType =
  questionType === "SENTENCE_COMPLETION"
    ? "TEXT_INPUT"
      : questionType === "MULTIPLE_CHOICE"
        ? "RADIO_GROUP"
        : questionType === "MATCHING_HEADINGS" ||
            questionType === "MATCHING_INFORMATION"
          ? "MATCHING_SELECT"
          : "SELECT";

  const options =
    questionType === "TRUE_FALSE_NOT_GIVEN"
      ? ["TRUE", "FALSE", "NOT GIVEN"]
      : questionType === "YES_NO_NOT_GIVEN"
        ? ["YES", "NO", "NOT GIVEN"]
        : questionType === "MULTIPLE_CHOICE"
          ? ["A", "B", "C", "D"]
          : questionType === "MATCHING_HEADINGS" ||
              questionType === "MATCHING_INFORMATION"
            ? ["A", "B", "C", "D", "E"]
            : undefined;

  const correctAnswer =
    questionType === "TRUE_FALSE_NOT_GIVEN"
      ? "TRUE"
      : questionType === "YES_NO_NOT_GIVEN"
        ? "YES"
        : questionType === "MULTIPLE_CHOICE"
          ? "A"
            : questionType === "SENTENCE_COMPLETION"
            ? "research"
            : "A";

  return {
    id: questionNumber,
    questionNumber,
    passageNumber,
    questionType,
    rendererType,
    questionText: `Demo question ${questionNumber}`,
    options,
    correctAnswer,
    evidence: `full-p${passageNumber}`,
    evidenceText: `This is the evidence sentence for question ${questionNumber}.`,
    explanationVi: `Đây là giải thích mẫu cho câu ${questionNumber}.`,
  };
});

export const fullReadingTestDemo = {
  testId: "full-reading-test-demo",
  title: "IELTS Reading Full Test Demo",
  subtitle: "IELTS Reading · Full Test · 3 Passages",
  examType: "IELTS",
  skill: "READING",
  status: "PUBLISHED",
  estimatedTimeMinutes: 60,
  difficulty: "Band 6.0-7.5",
  topic: "Mixed Topics",
  source: "Teacher-created Full Test Demo",

  mediaLinks: {},

  paragraphs: [
    {
      id: "full-p1",
      passageNumber: 1,
      label: "1",
      text:
        "This is a short demo passage used to test the full IELTS Reading setup page. It represents Passage 1 in a three-passage reading test.",
      quickMapVi: "Đây là Passage 1 dùng để test giao diện full test.",
    },
    {
      id: "full-p2",
      passageNumber: 2,
      label: "1",
      text:
        "This is a short demo passage used to test passage selection and question grouping. It represents Passage 2 in a full reading test.",
      quickMapVi: "Đây là Passage 2 dùng để test chọn passage.",
    },
    {
      id: "full-p3",
      passageNumber: 3,
      label: "1",
      text:
        "This is a short demo passage used to test the Timed Test option. It represents Passage 3 and completes the 40-question full test structure.",
      quickMapVi: "Đây là Passage 3 dùng để test Timed Test.",
    },
  ],

  questions: fullTestQuestions,

  questionGroups: [
    {
      id: "full-p1-q1-5",
      passageNumber: 1,
      title: "Questions 1–5",
      questionType: "MATCHING_HEADINGS",
      rendererType: "MATCHING_SELECT",
      instruction: "Choose the correct heading.",
      questionIds: [1, 2, 3, 4, 5],
      targetId: "full-p1-q1-5",
      shouldHighlightSingleQuestion: false,
      options: ["A", "B", "C", "D", "E"].map((value) => ({
        value,
        label: value,
      })),
      items: [1, 2, 3, 4, 5].map((questionId) => ({
        questionId,
        label: `Question ${questionId}`,
      })),
    },
    {
      id: "full-p1-q6-13",
      passageNumber: 1,
      title: "Questions 6–13",
      questionType: "TRUE_FALSE_NOT_GIVEN",
      rendererType: "SELECT",
      instruction: "Choose TRUE, FALSE or NOT GIVEN.",
      questionIds: [6, 7, 8, 9, 10, 11, 12, 13],
      targetId: "full-p1-q6-13",
      shouldHighlightSingleQuestion: true,
      options: ["TRUE", "FALSE", "NOT GIVEN"].map((value) => ({
        value,
        label: value,
      })),
    },
    {
      id: "full-p2-q14-20",
      passageNumber: 2,
      title: "Questions 14–20",
      questionType: "MATCHING_INFORMATION",
      rendererType: "MATCHING_SELECT",
      instruction: "Match each question with the correct paragraph.",
      questionIds: [14, 15, 16, 17, 18, 19, 20],
      targetId: "full-p2-q14-20",
      shouldHighlightSingleQuestion: false,
      options: ["A", "B", "C", "D", "E"].map((value) => ({
        value,
        label: value,
      })),
      items: [14, 15, 16, 17, 18, 19, 20].map((questionId) => ({
        questionId,
        label: `Question ${questionId}`,
      })),
    },
    {
    id: "full-p2-q21-26",
    passageNumber: 2,
    title: "Questions 21–26",
    questionType: "SENTENCE_COMPLETION",
    rendererType: "TEXT_INPUT",
    instruction: "Complete the sentences using words from the passage.",
    answerLimit: { mode: "WORDS_ONLY", maxWords: 1 },
    questionIds: [21, 22, 23, 24, 25, 26],
    targetId: "full-p2-q21-26",
    shouldHighlightSingleQuestion: true,
    },
    {
      id: "full-p3-q27-32",
      passageNumber: 3,
      title: "Questions 27–32",
      questionType: "MULTIPLE_CHOICE",
      rendererType: "RADIO_GROUP",
      instruction: "Choose the correct answer.",
      questionIds: [27, 28, 29, 30, 31, 32],
      targetId: "full-p3-q27-32",
      shouldHighlightSingleQuestion: true,
      options: ["A", "B", "C", "D"].map((value) => ({
        value,
        label: value,
      })),
    },
    {
      id: "full-p3-q33-40",
      passageNumber: 3,
      title: "Questions 33–40",
      questionType: "YES_NO_NOT_GIVEN",
      rendererType: "SELECT",
      instruction: "Choose YES, NO or NOT GIVEN.",
      questionIds: [33, 34, 35, 36, 37, 38, 39, 40],
      targetId: "full-p3-q33-40",
      shouldHighlightSingleQuestion: true,
      options: ["YES", "NO", "NOT GIVEN"].map((value) => ({
        value,
        label: value,
      })),
    },
  ],

  passageMap: [],
  sentenceBreakdowns: [],
  // Question Language Help (V1): intentionally empty. Every question and
  // option in this lesson is procedurally generated placeholder text
  // (`Demo question ${questionNumber}`, bare-letter options like
  // { value: "A", label: "A" }) — there is no real English prose here to
  // translate. This is a genuine structural exception, not a coverage gap.
  questionLanguageHelp: [],
  study: {
    lexicon: kakapoPassageOneLexicon,
  },
  teacherKeywords: [],
} satisfies ReadingLesson & { study: Pick<ReadingStudyData, "lexicon"> };

export const fullReadingTestNavigatorItems: QuestionNavigatorItem[] =
  fullReadingTestDemo.questions.map((question) => ({
    id: question.id,
    targetId: `question-${question.id}`,
    highlightQuestionId: question.id,
  }));