import type { QuestionLanguageHelpEntry } from "../../../../types/reading.types";

// Question Language Help (V1). Full coverage for this lesson's 13
// questions — small enough to author completely. Group instructions are
// deliberately excluded (locked V1 scope; covered by the free "How to
// answer this" layer instead).
export const urbanNoiseQuestionLanguageHelp: QuestionLanguageHelpEntry[] = [
  // MATCHING_HEADINGS — shared heading pool (8 options for 5 paragraphs)
  {
    id: "qlh-urban-noise-heading-sensitive",
    target: {
      scope: "GROUP_OPTION",
      groupId: "noise-q1-5",
      optionKey: "Why some people are more sensitive to noise than others",
    },
    meaningVi: "Vì sao một số người nhạy cảm với tiếng ồn hơn những người khác",
  },
  {
    id: "qlh-urban-noise-heading-nuisance",
    target: {
      scope: "GROUP_OPTION",
      groupId: "noise-q1-5",
      optionKey: "A widespread nuisance now treated as a health issue",
    },
    meaningVi: "Một sự phiền toái phổ biến nay được xem là vấn đề sức khỏe",
  },
  {
    id: "qlh-urban-noise-heading-physical-toll",
    target: {
      scope: "GROUP_OPTION",
      groupId: "noise-q1-5",
      optionKey: "The physical toll of living with constant sound",
    },
    meaningVi: "Cái giá về thể chất của việc sống chung với âm thanh liên tục",
  },
  {
    id: "qlh-urban-noise-heading-relocating",
    target: {
      scope: "GROUP_OPTION",
      groupId: "noise-q1-5",
      optionKey: "The advantages of relocating away from busy city centres",
    },
    meaningVi: "Những lợi ích của việc chuyển ra khỏi trung tâm thành phố đông đúc",
  },
  {
    id: "qlh-urban-noise-heading-learning",
    target: {
      scope: "GROUP_OPTION",
      groupId: "noise-q1-5",
      optionKey: "A quiet cost to children's learning ability",
    },
    meaningVi: "Một cái giá âm thầm đối với khả năng học tập của trẻ em",
  },
  {
    id: "qlh-urban-noise-heading-adapted",
    target: {
      scope: "GROUP_OPTION",
      groupId: "noise-q1-5",
      optionKey: "Getting used to noise does not mean the body has adapted",
    },
    meaningVi: "Quen với tiếng ồn không có nghĩa là cơ thể đã thích nghi",
  },
  {
    id: "qlh-urban-noise-heading-research",
    target: {
      scope: "GROUP_OPTION",
      groupId: "noise-q1-5",
      optionKey: "A call for more scientific research into the causes of noise",
    },
    meaningVi: "Lời kêu gọi nghiên cứu khoa học nhiều hơn về nguyên nhân gây tiếng ồn",
  },
  {
    id: "qlh-urban-noise-heading-pollution",
    target: {
      scope: "GROUP_OPTION",
      groupId: "noise-q1-5",
      optionKey: "Calling for noise to be tackled like other forms of pollution",
    },
    meaningVi: "Kêu gọi xử lý tiếng ồn nghiêm túc như những hình thức ô nhiễm khác",
  },

  // TRUE_FALSE_NOT_GIVEN (questions 6-8)
  {
    id: "qlh-urban-noise-stem-6",
    target: { scope: "QUESTION_STEM", questionId: 6 },
    meaningVi:
      "Việc phơi nhiễm tiếng ồn đô thị kéo dài đã được liên kết với nguy cơ cao hơn về các vấn đề tim mạch trong dài hạn.",
  },
  {
    id: "qlh-urban-noise-stem-7",
    target: { scope: "QUESTION_STEM", questionId: 7 },
    meaningVi:
      "Cơ thể con người hoàn toàn ngừng phản ứng với tiếng ồn ngay khi người đó cảm thấy đã quen với nó.",
  },
  {
    id: "qlh-urban-noise-stem-8",
    target: { scope: "QUESTION_STEM", questionId: 8 },
    meaningVi:
      "Mọi thành phố hiện đã ban hành luật nghiêm ngặt hơn để giới hạn tiếng ồn xây dựng.",
  },

  // SUMMARY_COMPLETION (questions 9-11)
  {
    id: "qlh-urban-noise-stem-9",
    target: { scope: "QUESTION_STEM", questionId: 9 },
    meaningVi:
      "Việc phơi nhiễm tiếng ồn khiến cơ thể giải phóng các hormone căng thẳng như ____.",
  },
  {
    id: "qlh-urban-noise-stem-10",
    target: { scope: "QUESTION_STEM", questionId: 10 },
    meaningVi:
      "Phơi nhiễm tiếng ồn dài hạn đã được liên kết với nguy cơ cao hơn về các vấn đề ____.",
  },
  {
    id: "qlh-urban-noise-stem-11",
    target: { scope: "QUESTION_STEM", questionId: 11 },
    meaningVi:
      "Trẻ em học gần các con đường đông đúc hoặc sân bay đã có điểm ____ thấp hơn.",
  },

  // MULTIPLE_CHOICE (question 12) — stem + this question's own options
  {
    id: "qlh-urban-noise-stem-12",
    target: { scope: "QUESTION_STEM", questionId: 12 },
    meaningVi:
      "Theo bài đọc, vì sao mọi người có thể đánh giá thấp những tác động sức khỏe của tiếng ồn đô thị?",
  },
  {
    id: "qlh-urban-noise-12-option-a",
    target: { scope: "ANSWER_OPTION", questionId: 12, optionKey: "A" },
    meaningVi: "Mức độ tiếng ồn ở các thành phố thực ra đã giảm trong những năm gần đây.",
  },
  {
    id: "qlh-urban-noise-12-option-b",
    target: { scope: "ANSWER_OPTION", questionId: 12, optionKey: "B" },
    meaningVi:
      "Nhận thức có ý thức về tiếng ồn có thể phai nhạt dù cơ thể vẫn tiếp tục phản ứng với nó.",
  },
  {
    id: "qlh-urban-noise-12-option-c",
    target: { scope: "ANSWER_OPTION", questionId: 12, optionKey: "C" },
    meaningVi: "Tiếng ồn chỉ ảnh hưởng đến những người đã có sẵn vấn đề sức khỏe từ trước.",
  },
  {
    id: "qlh-urban-noise-12-option-d",
    target: { scope: "ANSWER_OPTION", questionId: 12, optionKey: "D" },
    meaningVi: "Hầu hết các thành phố đã loại bỏ được tiếng ồn giao thông và xây dựng.",
  },

  // MULTIPLE_CHOICE (question 13) — stem + this question's own options
  {
    id: "qlh-urban-noise-stem-13",
    target: { scope: "QUESTION_STEM", questionId: 13 },
    meaningVi: "Bài đọc đề xuất giải pháp nào để giảm tác động của tiếng ồn đô thị?",
  },
  {
    id: "qlh-urban-noise-13-option-a",
    target: { scope: "ANSWER_OPTION", questionId: 13, optionKey: "A" },
    meaningVi: "Chuyển tất cả các trường học ra khỏi trung tâm thành phố.",
  },
  {
    id: "qlh-urban-noise-13-option-b",
    target: { scope: "ANSWER_OPTION", questionId: 13, optionKey: "B" },
    meaningVi: "Tạo các vùng đệm cây xanh và cải thiện cách âm cho các tòa nhà.",
  },
  {
    id: "qlh-urban-noise-13-option-c",
    target: { scope: "ANSWER_OPTION", questionId: 13, optionKey: "C" },
    meaningVi: "Cấm toàn bộ hoạt động xây dựng ở khu vực đô thị.",
  },
  {
    id: "qlh-urban-noise-13-option-d",
    target: { scope: "ANSWER_OPTION", questionId: 13, optionKey: "D" },
    meaningVi: "Yêu cầu cư dân đeo thiết bị bảo vệ tai mọi lúc.",
  },
];
