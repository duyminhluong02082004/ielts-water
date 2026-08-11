import type {
  ReadingQuestion,
  ReadingQuestionGroup,
} from "../../../../types/reading.types";

// 8 heading options for 5 paragraphs (3 distractors) — deliberately more
// than a 1:1 heading-per-paragraph list, and each correct heading is a
// paraphrase of the paragraph's main idea rather than wording lifted from
// it, so matching requires reading the argument, not scanning for repeated
// words. See the lesson's implementation plan for why each distractor is
// genuinely wrong for every paragraph.
const MATCHING_HEADINGS_OPTIONS = [
  "Why some people are more sensitive to noise than others",
  "A widespread nuisance now treated as a health issue",
  "The physical toll of living with constant sound",
  "The advantages of relocating away from busy city centres",
  "A quiet cost to children's learning ability",
  "Getting used to noise does not mean the body has adapted",
  "A call for more scientific research into the causes of noise",
  "Calling for noise to be tackled like other forms of pollution",
];

export const urbanNoiseQuestions: ReadingQuestion[] = [
  {
    id: 1,
    questionNumber: 1,
    passageNumber: 1,
    questionType: "MATCHING_HEADINGS",
    rendererType: "MATCHING_SELECT",
    questionText: "Paragraph 1",
    options: MATCHING_HEADINGS_OPTIONS,
    correctAnswer: "A widespread nuisance now treated as a health issue",
    evidence: "noise-p1",
    evidenceText:
      "Increasingly, however, psychologists and public health researchers argue that chronic noise exposure affects both the body and the mind in ways that deserve far more attention than they currently receive.",
    explanationVi:
      "Đoạn 1 cho thấy tiếng ồn từ chỗ bị xem là phiền toái nhỏ đã được các nhà nghiên cứu coi là vấn đề sức khỏe cần chú ý nhiều hơn, vì vậy đáp án đúng là 'A widespread nuisance now treated as a health issue'.",
  },
  {
    id: 2,
    questionNumber: 2,
    passageNumber: 1,
    questionType: "MATCHING_HEADINGS",
    rendererType: "MATCHING_SELECT",
    questionText: "Paragraph 2",
    options: MATCHING_HEADINGS_OPTIONS,
    correctAnswer: "The physical toll of living with constant sound",
    evidence: "noise-p2",
    evidenceText:
      "Over months and years, researchers have linked this prolonged strain to a higher risk of cardiovascular problems, including high blood pressure and heart disease.",
    explanationVi:
      "Đoạn 2 mô tả những tác động thể chất (hormone căng thẳng, tim mạch) của việc sống trong tiếng ồn liên tục, vì vậy đáp án đúng là 'The physical toll of living with constant sound'.",
  },
  {
    id: 3,
    questionNumber: 3,
    passageNumber: 1,
    questionType: "MATCHING_HEADINGS",
    rendererType: "MATCHING_SELECT",
    questionText: "Paragraph 3",
    options: MATCHING_HEADINGS_OPTIONS,
    correctAnswer: "A quiet cost to children's learning ability",
    evidence: "noise-p3",
    evidenceText:
      "several studies of schoolchildren attending schools near busy roads or airports have found measurably weaker reading scores and slower memory recall compared with children at quieter schools",
    explanationVi:
      "Đoạn 3 nói về ảnh hưởng của tiếng ồn đến trí nhớ và kết quả học tập, đặc biệt ở trẻ em, vì vậy đáp án đúng là 'A quiet cost to children's learning ability'.",
  },
  {
    id: 4,
    questionNumber: 4,
    passageNumber: 1,
    questionType: "MATCHING_HEADINGS",
    rendererType: "MATCHING_SELECT",
    questionText: "Paragraph 4",
    options: MATCHING_HEADINGS_OPTIONS,
    correctAnswer: "Getting used to noise does not mean the body has adapted",
    evidence: "noise-p4",
    evidenceText:
      "the body continues to react to noise much as it did before habituation set in",
    explanationVi:
      "Đoạn 4 chỉ ra rằng dù con người cảm thấy đã quen với tiếng ồn, cơ thể vẫn tiếp tục phản ứng như trước, vì vậy đáp án đúng là 'Getting used to noise does not mean the body has adapted'.",
  },
  {
    id: 5,
    questionNumber: 5,
    passageNumber: 1,
    questionType: "MATCHING_HEADINGS",
    rendererType: "MATCHING_SELECT",
    questionText: "Paragraph 5",
    options: MATCHING_HEADINGS_OPTIONS,
    correctAnswer: "Calling for noise to be tackled like other forms of pollution",
    evidence: "noise-p5",
    evidenceText:
      "a growing number of urban planners and public health bodies now argue that noise should be regulated with the same seriousness as air pollution",
    explanationVi:
      "Đoạn 5 kêu gọi coi tiếng ồn nghiêm trọng như ô nhiễm không khí, vì vậy đáp án đúng là 'Calling for noise to be tackled like other forms of pollution'.",
  },
  {
    id: 6,
    questionNumber: 6,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    questionText:
      "Chronic exposure to urban noise has been linked to a higher long-term risk of cardiovascular problems.",
    options: ["TRUE", "FALSE", "NOT GIVEN"],
    correctAnswer: "TRUE",
    evidence: "noise-p2",
    evidenceText:
      "researchers have linked this prolonged strain to a higher risk of cardiovascular problems, including high blood pressure and heart disease.",
    explanationVi:
      "Bài đọc nói rõ nghiên cứu đã liên kết việc phơi nhiễm tiếng ồn kéo dài với nguy cơ cao hơn về các vấn đề tim mạch, vì vậy đáp án là TRUE.",
  },
  {
    id: 7,
    questionNumber: 7,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    questionText:
      "The human body completely stops reacting to noise once a person feels used to it.",
    options: ["TRUE", "FALSE", "NOT GIVEN"],
    correctAnswer: "FALSE",
    evidence: "noise-p4",
    evidenceText:
      "the body continues to react to noise much as it did before habituation set in",
    explanationVi:
      "Bài đọc nói cơ thể vẫn tiếp tục phản ứng với tiếng ồn dù người đó cảm thấy đã quen, nên khẳng định 'hoàn toàn ngừng phản ứng' là sai, đáp án là FALSE.",
  },
  {
    id: 8,
    questionNumber: 8,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    questionText: "Every city has now introduced stricter laws limiting construction noise.",
    options: ["TRUE", "FALSE", "NOT GIVEN"],
    correctAnswer: "NOT GIVEN",
    evidence: "noise-p5",
    evidenceText:
      "Whether such measures are widely adopted may depend on how successfully researchers can convince city governments",
    explanationVi:
      "Bài đọc chỉ đề xuất các biện pháp như giới hạn giờ thi công như một khả năng trong tương lai, không khẳng định thành phố nào đã ban hành luật, nên đáp án là NOT GIVEN.",
  },
  {
    id: 9,
    questionNumber: 9,
    passageNumber: 1,
    questionType: "SUMMARY_COMPLETION",
    rendererType: "TEXT_INPUT",
    questionText: "Noise exposure causes the body to release stress hormones such as ____.",
    correctAnswer: "cortisol",
    evidence: "noise-p2",
    evidenceText: "The brain triggers the release of hormones such as cortisol",
    explanationVi:
      "Bài đọc nói não bộ kích hoạt giải phóng hormone như cortisol khi cơ thể tiếp xúc với tiếng ồn, vì vậy đáp án là cortisol.",
  },
  {
    id: 10,
    questionNumber: 10,
    passageNumber: 1,
    questionType: "SUMMARY_COMPLETION",
    rendererType: "TEXT_INPUT",
    questionText: "Long-term noise exposure has been linked to a higher risk of ____ problems.",
    correctAnswer: "cardiovascular",
    evidence: "noise-p2",
    evidenceText: "a higher risk of cardiovascular problems",
    explanationVi:
      "Bài đọc nói việc phơi nhiễm tiếng ồn kéo dài liên quan đến nguy cơ cao hơn về các vấn đề tim mạch (cardiovascular), vì vậy đáp án là cardiovascular.",
  },
  {
    id: 11,
    questionNumber: 11,
    passageNumber: 1,
    questionType: "SUMMARY_COMPLETION",
    rendererType: "TEXT_INPUT",
    questionText: "Children studying near busy roads or airports have shown weaker ____ scores.",
    correctAnswer: "reading",
    evidence: "noise-p3",
    evidenceText:
      "measurably weaker reading scores and slower memory recall compared with children at quieter schools",
    explanationVi:
      "Bài đọc nói học sinh gần đường lớn hoặc sân bay có điểm reading thấp hơn, vì vậy đáp án là reading.",
  },
  {
    id: 12,
    questionNumber: 12,
    passageNumber: 1,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "RADIO_GROUP",
    questionText:
      "According to the passage, why might people underestimate the health effects of urban noise?",
    options: [
      "A. Noise levels in cities have actually been decreasing in recent years.",
      "B. Conscious awareness of noise can fade even though the body keeps reacting to it.",
      "C. Noise only affects people who already have pre-existing health conditions.",
      "D. Most cities have already eliminated traffic and construction noise.",
    ],
    correctAnswer: "B",
    evidence: "noise-p4",
    evidenceText:
      "the mind may stop paying attention long before the body stops paying a price, leaving a hidden physiological cost that standard self-reported comfort surveys fail to capture.",
    explanationVi:
      "Bài đọc giải thích rằng nhận thức của con người về tiếng ồn có thể giảm dần dù cơ thể vẫn tiếp tục phản ứng, khiến người ta đánh giá thấp tác động sức khỏe thực sự, vì vậy đáp án đúng là B.",
  },
  {
    id: 13,
    questionNumber: 13,
    passageNumber: 1,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "RADIO_GROUP",
    questionText: "What solution does the passage suggest for reducing the impact of urban noise?",
    options: [
      "A. Moving all schools away from city centres.",
      "B. Creating green buffer zones and improving sound insulation in buildings.",
      "C. Banning all construction work in urban areas.",
      "D. Requiring residents to wear ear protection at all times.",
    ],
    correctAnswer: "B",
    evidence: "noise-p5",
    evidenceText:
      "planting green buffer zones of trees and shrubs along busy roads, restricting construction work to fixed hours, and requiring better sound insulation in new residential buildings",
    explanationVi:
      "Bài đọc đề xuất trồng vùng đệm cây xanh và cải thiện cách âm cho các tòa nhà, vì vậy đáp án đúng là B.",
  },
];

export const urbanNoiseQuestionGroups: ReadingQuestionGroup[] = [
  {
    id: "noise-q1-5",
    passageNumber: 1,
    title: "Questions 1–5",
    questionType: "MATCHING_HEADINGS",
    rendererType: "MATCHING_SELECT",
    instruction:
      "The passage has five paragraphs. Choose the correct heading for each paragraph from the list of headings below.",
    questionIds: [1, 2, 3, 4, 5],
    targetId: "noise-q1-5",
    shouldHighlightSingleQuestion: false,
    options: MATCHING_HEADINGS_OPTIONS.map((value) => ({ value, label: value })),
    items: [
      { questionId: 1, label: "Paragraph 1" },
      { questionId: 2, label: "Paragraph 2" },
      { questionId: 3, label: "Paragraph 3" },
      { questionId: 4, label: "Paragraph 4" },
      { questionId: 5, label: "Paragraph 5" },
    ],
  },
  {
    id: "noise-q6-8",
    passageNumber: 1,
    title: "Questions 6–8",
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    instruction: "Do the following statements agree with the information given in the passage?",
    questionIds: [6, 7, 8],
    targetId: "noise-q6-8",
    shouldHighlightSingleQuestion: true,
    options: [
      { value: "TRUE", label: "TRUE" },
      { value: "FALSE", label: "FALSE" },
      { value: "NOT GIVEN", label: "NOT GIVEN" },
    ],
  },
  {
    id: "noise-q9-11",
    passageNumber: 1,
    title: "Questions 9–11",
    questionType: "SUMMARY_COMPLETION",
    rendererType: "TEXT_INPUT",
    instruction: "Complete the summary below. Choose ONE WORD ONLY from the passage for each answer.",
    answerLimit: { maxWords: 1 },
    questionIds: [9, 10, 11],
    targetId: "noise-q9-11",
    shouldHighlightSingleQuestion: true,
    summary: {
      textBefore:
        "When the body is exposed to noise, it responds by releasing stress hormones such as ",
      blanks: [
        {
          questionId: 9,
          textAfter:
            ", which can raise heart rate and blood pressure. Long-term exposure has been linked to a higher risk of ",
        },
        {
          questionId: 10,
          textAfter:
            " problems. Processing unwanted sound also increases cognitive load, and children who attend school near busy roads or airports have shown weaker ",
        },
        {
          questionId: 11,
          textAfter: " scores than children at quieter schools.",
        },
      ],
    },
  },
  {
    id: "noise-q12-13",
    passageNumber: 1,
    title: "Questions 12–13",
    questionType: "MULTIPLE_CHOICE",
    rendererType: "RADIO_GROUP",
    instruction: "Choose the correct letter, A, B, C or D.",
    questionIds: [12, 13],
    targetId: "noise-q12-13",
    shouldHighlightSingleQuestion: true,
  },
];
