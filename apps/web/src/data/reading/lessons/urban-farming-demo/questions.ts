import type {
  ReadingQuestion,
  ReadingQuestionGroup,
} from "../../../../types/reading.types";

export const urbanFarmingQuestions: ReadingQuestion[] = [
  // Questions 1-5: True / False / Not Given
  {
    id: 1,
    questionNumber: 1,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    questionText:
      "Some large urban farming operations sell food directly to restaurants.",
    options: ["TRUE", "FALSE", "NOT GIVEN"],
    correctAnswer: "TRUE",
    evidence: "urban-p1",
    evidenceText:
      "large commercial operations that supply local shops and restaurants",
    explanationVi:
      "Bài đọc nói rõ có những mô hình urban farming quy mô lớn cung cấp thực phẩm cho cửa hàng và nhà hàng địa phương.",
  },
  {
    id: 2,
    questionNumber: 2,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    questionText: "Vertical farms usually depend on natural sunlight to grow crops.",
    options: ["TRUE", "FALSE", "NOT GIVEN"],
    correctAnswer: "FALSE",
    evidence: "urban-p3",
    evidenceText:
      "Instead of natural sunlight and soil, these farms typically rely on LED lighting",
    explanationVi:
      "Bài đọc nói vertical farming dùng đèn LED thay vì ánh sáng mặt trời tự nhiên, nên câu này SAI.",
  },
  {
    id: 3,
    questionNumber: 3,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    questionText:
      "Looking after a shared plot can give residents a chance for social contact.",
    options: ["TRUE", "FALSE", "NOT GIVEN"],
    correctAnswer: "TRUE",
    evidence: "urban-p5",
    evidenceText:
      "tending a shared plot can be a valuable source of exercise and social contact",
    explanationVi:
      "Bài đọc nói chăm sóc một mảnh vườn chung có thể mang lại cơ hội giao tiếp xã hội, đúng như câu hỏi.",
  },
  {
    id: 4,
    questionNumber: 4,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    questionText: "Schools charge students an extra fee to visit local urban farms.",
    options: ["TRUE", "FALSE", "NOT GIVEN"],
    correctAnswer: "NOT GIVEN",
    evidence: "urban-p6",
    evidenceText:
      "Schools bring pupils to nearby rooftop or community farms so that they can see, touch and sometimes taste the food they have grown themselves.",
    explanationVi:
      "Bài đọc không hề đề cập đến việc trường học thu phí khi tham quan trang trại đô thị.",
  },
  {
    id: 5,
    questionNumber: 5,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    questionText:
      "Urban farming is expected to completely replace conventional agriculture.",
    options: ["TRUE", "FALSE", "NOT GIVEN"],
    correctAnswer: "FALSE",
    evidence: "urban-p7",
    evidenceText:
      "urban farming cannot realistically replace conventional agriculture on a large scale",
    explanationVi:
      "Bài đọc nói urban farming không thể thay thế hoàn toàn nông nghiệp truyền thống quy mô lớn, nên câu này SAI.",
  },

  // Questions 6-9: Sentence Completion
  {
    id: 6,
    questionNumber: 6,
    passageNumber: 1,
    questionType: "SENTENCE_COMPLETION",
    rendererType: "TEXT_INPUT",
    questionText: "Rooftop farms can sometimes cover several thousand square ______.",
    correctAnswer: "metres",
    evidence: "urban-p2",
    evidenceText: "sometimes covering several thousand square metres",
    explanationVi: "Từ cần điền là metres, theo cụm 'several thousand square metres'.",
  },
  {
    id: 7,
    questionNumber: 7,
    passageNumber: 1,
    questionType: "SENTENCE_COMPLETION",
    rendererType: "TEXT_INPUT",
    questionText:
      "Because urban-grown food does not travel as far to reach shops and kitchens, less ______ is needed to transport it.",
    correctAnswer: "fuel",
    evidence: "urban-p4",
    evidenceText: "This shorter supply chain also lowers the amount of fuel used in transport",
    explanationVi:
      "Từ cần điền là fuel. Bài đọc nói chuỗi cung ứng ngắn hơn giúp giảm lượng nhiên liệu (fuel) cần dùng để vận chuyển.",
  },
  {
    id: 8,
    questionNumber: 8,
    passageNumber: 1,
    questionType: "SENTENCE_COMPLETION",
    rendererType: "TEXT_INPUT",
    questionText:
      "High property prices make it difficult to set aside land for growing ______ rather than for housing or offices.",
    correctAnswer: "food",
    evidence: "urban-p7",
    evidenceText:
      "High property prices also make it difficult to set aside land for growing food rather than for housing or offices",
    explanationVi: "Từ cần điền là food, theo cụm 'set aside land for growing food'.",
  },
  {
    id: 9,
    questionNumber: 9,
    passageNumber: 1,
    questionType: "SENTENCE_COMPLETION",
    rendererType: "TEXT_INPUT",
    questionText:
      "Running the lights, heating and water pumps in a vertical farm all depend on one continuous resource: ______.",
    correctAnswer: "electricity",
    evidence: "urban-p8",
    evidenceText:
      "Vertical farms need a constant supply of electricity for lighting, heating and pumping water",
    explanationVi:
      "Từ cần điền là electricity. Đèn chiếu sáng, hệ thống sưởi và bơm nước trong trang trại thẳng đứng đều cần nguồn điện liên tục.",
  },

  // Questions 10-13: Short Answer
  {
    id: 10,
    questionNumber: 10,
    passageNumber: 1,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText:
      "What is the name of the method that grows crops in nutrient-rich water instead of soil?",
    correctAnswer: "hydroponics",
    evidence: "urban-p3",
    evidenceText: "a method known as hydroponics",
    explanationVi:
      "Phương pháp trồng cây trong nước giàu dinh dưỡng thay vì đất được gọi là hydroponics.",
  },
  {
    id: 11,
    questionNumber: 11,
    passageNumber: 1,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText:
      "According to the passage, what habits might hands-on farm visits encourage in children later in life?",
    correctAnswer: "healthier eating habits",
    evidence: "urban-p6",
    evidenceText: "can encourage healthier eating habits later in life",
    explanationVi:
      "Bài đọc nói trải nghiệm thực tế có thể khuyến khích thói quen ăn uống lành mạnh hơn (healthier eating habits) ở trẻ — câu hỏi yêu cầu đúng loại HABITS, nên cần đủ ba từ.",
  },
  {
    id: 12,
    questionNumber: 12,
    passageNumber: 1,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText:
      "According to the passage, what kind of investment is required to set up high-tech farming equipment?",
    correctAnswer: "upfront investment",
    evidence: "urban-p8",
    evidenceText: "Setting up the necessary equipment also demands upfront investment",
    explanationVi:
      "Bài đọc nói việc lắp đặt thiết bị công nghệ cao đòi hỏi khoản đầu tư ban đầu (upfront investment) — câu hỏi yêu cầu đúng LOẠI đầu tư, nên chỉ trả lời 'investment' là chưa đủ.",
  },
  {
    id: 13,
    questionNumber: 13,
    passageNumber: 1,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText:
      "Besides grants, what else do some city governments now offer to groups willing to convert unused land into gardens?",
    correctAnswer: "reduced rent",
    evidence: "urban-p9",
    evidenceText:
      "A number of city governments now offer grants or reduced rent to groups willing to convert unused land into productive gardens",
    explanationVi:
      "Ngoài grants, bài đọc còn nhắc đến reduced rent mà một số chính quyền thành phố cung cấp.",
  },
];

export const urbanFarmingQuestionGroups: ReadingQuestionGroup[] = [
  {
    id: "urban-q1-5",
    passageNumber: 1,
    title: "Questions 1–5",
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    instruction: "Do the following statements agree with the information in the passage?",
    questionIds: [1, 2, 3, 4, 5],
    targetId: "urban-q1-5",
    shouldHighlightSingleQuestion: true,
    options: [
      { value: "TRUE", label: "TRUE" },
      { value: "FALSE", label: "FALSE" },
      { value: "NOT GIVEN", label: "NOT GIVEN" },
    ],
  },
  {
    id: "urban-q6-9",
    passageNumber: 1,
    title: "Questions 6–9",
    questionType: "SENTENCE_COMPLETION",
    rendererType: "TEXT_INPUT",
    instruction: "Complete the sentences below.",
    answerLimit: { mode: "WORDS_ONLY", maxWords: 1 },
    questionIds: [6, 7, 8, 9],
    targetId: "urban-q6-9",
    shouldHighlightSingleQuestion: true,
  },
  {
    id: "urban-q10-13",
    passageNumber: 1,
    title: "Questions 10–13",
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    instruction: "Answer the questions below.",
    answerLimit: { mode: "WORDS_ONLY", maxWords: 3 },
    questionIds: [10, 11, 12, 13],
    targetId: "urban-q10-13",
    shouldHighlightSingleQuestion: true,
  },
];
