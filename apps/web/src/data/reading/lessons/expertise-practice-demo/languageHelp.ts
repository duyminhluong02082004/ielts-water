import type { QuestionLanguageHelpEntry } from "../../../../types/reading.types";

// Question Language Help (V1). Full coverage for this lesson's 14
// questions — authored from zero, so completeness was practical from the
// start. Group instructions are deliberately excluded (locked V1 scope;
// covered by the free "How to answer this" layer instead).
export const expertisePracticeQuestionLanguageHelp: QuestionLanguageHelpEntry[] = [
  // TRUE_FALSE_NOT_GIVEN (questions 1-6)
  {
    id: "qlh-expertise-stem-1",
    target: { scope: "QUESTION_STEM", questionId: 1 },
    meaningVi:
      "Theo quan điểm mà bài đọc mô tả là phổ biến, điểm xuất phát của một người không nên ngăn cản họ đạt trình độ đỉnh cao, miễn là họ luyện tập đủ nhiều.",
  },
  {
    id: "qlh-expertise-stem-2",
    target: { scope: "QUESTION_STEM", questionId: 2 },
    meaningVi:
      "Nghiên cứu trong các lĩnh vực như âm nhạc và cờ vua khiến luyện tập có chủ đích trông có vẻ đặc biệt mạnh mẽ, một phần vì thành tích trong các lĩnh vực này có thể được đo lường với độ chính xác cao.",
  },
  {
    id: "qlh-expertise-stem-3",
    target: { scope: "QUESTION_STEM", questionId: 3 },
    meaningVi:
      "Nghiên cứu sau này xác nhận rằng luyện tập có chủ đích giải thích một phần tương tự lớn của sự khác biệt về thành tích ở mọi lĩnh vực được nghiên cứu.",
  },
  {
    id: "qlh-expertise-stem-4",
    target: { scope: "QUESTION_STEM", questionId: 4 },
    meaningVi:
      "Các nhà nghiên cứu đồng thuận rằng khả năng di truyền là nguyên nhân chính của những khác biệt cá nhân được mô tả trong bài đọc.",
  },
  {
    id: "qlh-expertise-stem-5",
    target: { scope: "QUESTION_STEM", questionId: 5 },
    meaningVi:
      "Các tác giả phổ biến đã cố ý loại bỏ những hạn định của nghiên cứu để tạo ra một tuyên bố dễ nhớ hơn.",
  },
  {
    id: "qlh-expertise-stem-6",
    target: { scope: "QUESTION_STEM", questionId: 6 },
    meaningVi:
      "Các nhà nghiên cứu làm phức tạp thêm quan điểm ban đầu cuối cùng kết luận rằng luyện tập có chủ đích ít có tác dụng thực sự đối với thành tích.",
  },

  // MATCHING_SENTENCE_ENDINGS (questions 7-9) — stems + shared ending pool
  {
    id: "qlh-expertise-stem-7",
    target: { scope: "QUESTION_STEM", questionId: 7 },
    meaningVi: "Các lĩnh vực có cấu trúc khiến quan điểm lấy luyện tập làm trung tâm trở nên thuyết phục một phần vì",
  },
  {
    id: "qlh-expertise-stem-8",
    target: { scope: "QUESTION_STEM", questionId: 8 },
    meaningVi: "Khi cùng quan điểm đó được kiểm chứng trên phạm vi lĩnh vực rộng hơn, các nhà nghiên cứu phát hiện rằng",
  },
  {
    id: "qlh-expertise-stem-9",
    target: { scope: "QUESTION_STEM", questionId: 9 },
    meaningVi:
      "Phát hiện rằng những người có lượng luyện tập tương đương có thể đạt trình độ kỹ năng khác nhau ngụ ý rằng",
  },
  {
    id: "qlh-expertise-ending-a",
    target: { scope: "GROUP_OPTION", groupId: "expertise-q7-9", optionKey: "A" },
    meaningVi: "luyện tập và kỹ năng có thể được đo lường với độ chính xác bất thường.",
  },
  {
    id: "qlh-expertise-ending-b",
    target: { scope: "GROUP_OPTION", groupId: "expertise-q7-9", optionKey: "B" },
    meaningVi: "sự thất bại luôn là kết quả của việc thiếu nỗ lực cá nhân.",
  },
  {
    id: "qlh-expertise-ending-c",
    target: { scope: "GROUP_OPTION", groupId: "expertise-q7-9", optionKey: "C" },
    meaningVi: "độ mạnh của mối liên hệ giữa luyện tập và thành tích khác nhau đáng kể giữa các lĩnh vực.",
  },
  {
    id: "qlh-expertise-ending-d",
    target: { scope: "GROUP_OPTION", groupId: "expertise-q7-9", optionKey: "D" },
    meaningVi: "phiên bản đơn giản hóa dễ nhớ và dễ lặp lại hơn bản gốc thận trọng.",
  },
  {
    id: "qlh-expertise-ending-e",
    target: { scope: "GROUP_OPTION", groupId: "expertise-q7-9", optionKey: "E" },
    meaningVi: "riêng lượng luyện tập không thể giải thích đầy đủ sự khác biệt giữa các cá nhân.",
  },
  {
    id: "qlh-expertise-ending-f",
    target: { scope: "GROUP_OPTION", groupId: "expertise-q7-9", optionKey: "F" },
    meaningVi: "luyện tập có chủ đích được chứng minh là không có tác động đáng kể đến thành tích ở hầu hết các lĩnh vực.",
  },

  // SUMMARY_COMPLETION (questions 10-12)
  {
    id: "qlh-expertise-stem-10",
    target: { scope: "QUESTION_STEM", questionId: 10 },
    meaningVi: "trong một số lĩnh vực ______, tuân theo quy tắc, mối liên hệ vẫn mạnh mẽ",
  },
  {
    id: "qlh-expertise-stem-11",
    target: { scope: "QUESTION_STEM", questionId: 11 },
    meaningVi: "cho thấy những ______ cá nhân mà riêng lượng luyện tập không thể giải thích",
  },
  {
    id: "qlh-expertise-stem-12",
    target: { scope: "QUESTION_STEM", questionId: 12 },
    meaningVi: "có thể bao gồm cả ______ của việc luyện tập đó, chứ không chỉ số lượng",
  },

  // MULTIPLE_CHOICE (questions 13-14)
  {
    id: "qlh-expertise-stem-13",
    target: { scope: "QUESTION_STEM", questionId: 13 },
    meaningVi: "Mục đích chính của tác giả trong bài đọc này là gì?",
  },
  {
    id: "qlh-expertise-13-option-a",
    target: { scope: "ANSWER_OPTION", questionId: 13, optionKey: "A" },
    meaningVi: "Để chứng minh rằng năng khiếu bẩm sinh quan trọng hơn luyện tập trong việc quyết định sự thành thạo.",
  },
  {
    id: "qlh-expertise-13-option-b",
    target: { scope: "ANSWER_OPTION", questionId: 13, optionKey: "B" },
    meaningVi:
      "Để theo dõi cách một phát hiện nghiên cứu được hạn định cẩn thận trở thành một quan điểm phổ biến bị đơn giản hóa quá mức, và lập luận để khôi phục lại sự tinh tế ban đầu của nó.",
  },
  {
    id: "qlh-expertise-13-option-c",
    target: { scope: "ANSWER_OPTION", questionId: 13, optionKey: "C" },
    meaningVi: "Để lập luận rằng luyện tập có chủ đích không có mối liên hệ đáng kể nào với sự thành thạo ở bất kỳ lĩnh vực nào.",
  },
  {
    id: "qlh-expertise-13-option-d",
    target: { scope: "ANSWER_OPTION", questionId: 13, optionKey: "D" },
    meaningVi: "Để mô tả chi tiết một nghiên cứu cụ thể và đánh giá phương pháp luận của nó.",
  },
  {
    id: "qlh-expertise-stem-14",
    target: { scope: "QUESTION_STEM", questionId: 14 },
    meaningVi:
      "Theo bài đọc, ý nào sau đây mô tả đúng nhất mối quan hệ giữa lượng luyện tập và thành tích?",
  },
  {
    id: "qlh-expertise-14-option-a",
    target: { scope: "ANSWER_OPTION", questionId: 14, optionKey: "A" },
    meaningVi: "Lượng luyện tập là yếu tố duy nhất dự đoán đáng tin cậy thành tích ở mọi lĩnh vực.",
  },
  {
    id: "qlh-expertise-14-option-b",
    target: { scope: "ANSWER_OPTION", questionId: 14, optionKey: "B" },
    meaningVi: "Lượng luyện tập được chứng minh là không có mối quan hệ nào có thể đo lường được với thành tích khi các yếu tố khác được xem xét.",
  },
  {
    id: "qlh-expertise-14-option-c",
    target: { scope: "ANSWER_OPTION", questionId: 14, optionKey: "C" },
    meaningVi:
      "Lượng luyện tập là một yếu tố quan trọng ảnh hưởng đến thành tích, nhưng tự nó không giải thích đầy đủ sự khác biệt giữa các cá nhân.",
  },
  {
    id: "qlh-expertise-14-option-d",
    target: { scope: "ANSWER_OPTION", questionId: 14, optionKey: "D" },
    meaningVi: "Lượng luyện tập chỉ quan trọng trong các lĩnh vực như âm nhạc và cờ vua, và không liên quan ở nơi khác.",
  },
];
