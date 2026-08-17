import type { QuestionLanguageHelpEntry } from "../../../../types/reading.types";

// Question Language Help (V1). Full coverage for this lesson's 13
// questions — small enough to author completely. Group instructions are
// deliberately excluded (locked V1 scope; covered by the free "How to
// answer this" layer instead).
export const urbanFarmingQuestionLanguageHelp: QuestionLanguageHelpEntry[] = [
  // MATCHING_HEADINGS — shared heading pool
  {
    id: "qlh-urban-farming-heading-space",
    target: {
      scope: "GROUP_OPTION",
      groupId: "urban-q1-3",
      optionKey: "A new use for city space",
    },
    meaningVi: "Một công dụng mới cho không gian đô thị",
  },
  {
    id: "qlh-urban-farming-heading-limits",
    target: {
      scope: "GROUP_OPTION",
      groupId: "urban-q1-3",
      optionKey: "Practical limits",
    },
    meaningVi: "Những giới hạn thực tế",
  },
  {
    id: "qlh-urban-farming-heading-education",
    target: {
      scope: "GROUP_OPTION",
      groupId: "urban-q1-3",
      optionKey: "Educational value",
    },
    meaningVi: "Giá trị giáo dục",
  },

  // TRUE_FALSE_NOT_GIVEN (questions 4-6)
  {
    id: "qlh-urban-farming-stem-4",
    target: { scope: "QUESTION_STEM", questionId: 4 },
    meaningVi: "Nông nghiệp đô thị có thể giảm một phần khí thải từ vận chuyển.",
  },
  {
    id: "qlh-urban-farming-stem-5",
    target: { scope: "QUESTION_STEM", questionId: 5 },
    meaningVi: "Nông nghiệp đô thị có thể thay thế hoàn toàn nông nghiệp truyền thống.",
  },
  {
    id: "qlh-urban-farming-stem-6",
    target: { scope: "QUESTION_STEM", questionId: 6 },
    meaningVi: "Hầu hết các trang trại đô thị do các công ty tư nhân vận hành.",
  },

  // SENTENCE_COMPLETION (questions 7-10)
  {
    id: "qlh-urban-farming-stem-7",
    target: { scope: "QUESTION_STEM", questionId: 7 },
    meaningVi: "Các mảnh đất trong thành phố thường ______.",
  },
  {
    id: "qlh-urban-farming-stem-8",
    target: { scope: "QUESTION_STEM", questionId: 8 },
    meaningVi: "Chất lượng đất trong thành phố có thể ______.",
  },
  {
    id: "qlh-urban-farming-stem-9",
    target: { scope: "QUESTION_STEM", questionId: 9 },
    meaningVi: "Trang trại đô thị có thể được dùng làm không gian ______.",
  },
  {
    id: "qlh-urban-farming-stem-10",
    target: { scope: "QUESTION_STEM", questionId: 10 },
    meaningVi: "Học sinh có thể tìm hiểu ______ đến từ đâu.",
  },

  // SHORT_ANSWER (questions 11-13)
  {
    id: "qlh-urban-farming-stem-11",
    target: { scope: "QUESTION_STEM", questionId: 11 },
    meaningVi: "Nêu tên một nơi có thể trồng thực phẩm trong thành phố.",
  },
  {
    id: "qlh-urban-farming-stem-12",
    target: { scope: "QUESTION_STEM", questionId: 12 },
    meaningVi:
      "Điều gì khiến việc sản xuất thực phẩm quy mô lớn trở nên khó khăn trong thành phố?",
  },
  {
    id: "qlh-urban-farming-stem-13",
    target: { scope: "QUESTION_STEM", questionId: 13 },
    meaningVi: "Học sinh có thể tìm hiểu về loại tiêu dùng nào?",
  },
];
