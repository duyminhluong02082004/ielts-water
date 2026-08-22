import type {
  ReadingQuestion,
  ReadingQuestionGroup,
} from "../../../../types/reading.types";

// 6 endings for 3 stems (3 correct + 3 distractors, mirroring real IELTS
// convention). Every distractor is a real idea taken from elsewhere in the
// passage and misapplied to the wrong stem, rather than an unrelated
// invented statement — see the group comment below for which sentence each
// distractor is drawn from.
const MATCHING_ENDINGS_OPTIONS = [
  { value: "A", label: "practice and skill could be measured with unusual precision." },
  { value: "B", label: "failure is always the result of insufficient personal effort." },
  {
    value: "C",
    label: "the strength of the link between practice and performance varied considerably from one field to another.",
  },
  {
    value: "D",
    label: "the simplified version was easier to remember and repeat than the cautious original.",
  },
  {
    value: "E",
    label: "practice quantity alone cannot fully account for the differences between individuals.",
  },
  {
    value: "F",
    label: "deliberate practice was shown to have no meaningful effect on performance in most fields.",
  },
];

export const expertisePracticeQuestions: ReadingQuestion[] = [
  // Questions 1-6: True / False / Not Given
  {
    id: 1,
    questionNumber: 1,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    questionText:
      "According to the view the article describes as popular, a person's starting point should not prevent them from reaching an elite level, provided they practise enough.",
    options: ["TRUE", "FALSE", "NOT GIVEN"],
    correctAnswer: "TRUE",
    evidence: "expertise-p1",
    evidenceText:
      "virtually anyone who commits enough hours to focused, effortful training in a skill can eventually reach an elite level, regardless of where they started",
    explanationVi:
      "Bài đọc nói quan điểm phổ biến cho rằng gần như bất kỳ ai luyện tập đủ nhiều đều có thể đạt trình độ đỉnh cao, bất kể điểm xuất phát, nên đáp án là TRUE.",
  },
  {
    id: 2,
    questionNumber: 2,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    questionText:
      "Research in fields such as music and chess made deliberate practice look especially powerful partly because performance in these fields can be measured with unusual precision.",
    options: ["TRUE", "FALSE", "NOT GIVEN"],
    correctAnswer: "TRUE",
    evidence: "expertise-p2",
    evidenceText:
      "structured domains of this kind offer exceptionally clean conditions for measuring both practice and skill, they made an unusually persuasive case that deliberate effort, rather than any fixed starting advantage, carried most of the explanatory power",
    explanationVi:
      "Bài đọc nói các lĩnh vực có cấu trúc rõ ràng cho phép đo lường luyện tập và kỹ năng chính xác, khiến luyện tập trông có vẻ là yếu tố quyết định, nên đáp án là TRUE.",
  },
  {
    id: 3,
    questionNumber: 3,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    questionText:
      "Later research confirmed that deliberate practice explains a similarly large share of performance differences in every field studied.",
    options: ["TRUE", "FALSE", "NOT GIVEN"],
    correctAnswer: "FALSE",
    evidence: "expertise-p3",
    evidenceText:
      "Findings differ enough across domains that no single figure can honestly summarise how much variation in performance practice actually explains",
    explanationVi:
      "Bài đọc nói kết quả khác nhau đáng kể giữa các lĩnh vực, không có một con số chung nào áp dụng cho mọi lĩnh vực, nên khẳng định 'tương tự ở mọi lĩnh vực' là sai — đáp án là FALSE.",
  },
  {
    id: 4,
    questionNumber: 4,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    questionText:
      "Researchers agree that inherited ability is the main cause of the individual differences described in the passage.",
    options: ["TRUE", "FALSE", "NOT GIVEN"],
    correctAnswer: "NOT GIVEN",
    evidence: "expertise-p4",
    evidenceText: "no single alternative explanation has been firmly established in its place",
    explanationVi:
      "Bài đọc nói chưa có lời giải thích thay thế nào được xác lập chắc chắn, nhưng không hề nói các nhà nghiên cứu 'đồng thuận' rằng khả năng bẩm sinh là nguyên nhân chính — đáp án là NOT GIVEN.",
  },
  {
    id: 5,
    questionNumber: 5,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    questionText:
      "Popular authors deliberately stripped away the research's qualifications in order to produce a claim that was easier to remember.",
    options: ["TRUE", "FALSE", "NOT GIVEN"],
    correctAnswer: "NOT GIVEN",
    evidence: "expertise-p5",
    evidenceText:
      "This oversimplification proved unusually persistent, since qualifications that complicate a message rarely survive the retelling as well as the message itself, particularly when the simplified version is more memorable and considerably easier to repeat than the hedged original.",
    explanationVi:
      "Bài đọc chỉ mô tả việc mất đi các hạn định (qualification) như một khuynh hướng chung khi thông tin được truyền lại nhiều lần — bản đơn giản hóa dễ nhớ và dễ lặp lại hơn nên 'sống sót' tốt hơn. Bài đọc không hề nói các tác giả phổ biến CỐ Ý loại bỏ những hạn định đó, cũng không phủ nhận điều này — nên đáp án là NOT GIVEN.",
  },
  {
    id: 6,
    questionNumber: 6,
    passageNumber: 1,
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    questionText:
      "The researchers who complicated the original claim ultimately concluded that deliberate practice has little real effect on performance.",
    options: ["TRUE", "FALSE", "NOT GIVEN"],
    correctAnswer: "FALSE",
    evidence: "expertise-p7",
    evidenceText:
      "those who practised more deliberately and more consistently still tended to outperform those who practised less",
    explanationVi:
      "Bài đọc nói rõ những người luyện tập có chủ đích và đều đặn hơn vẫn có xu hướng đạt kết quả tốt hơn — bằng chứng không hề cho thấy luyện tập 'ít có tác dụng thực sự', nên đáp án là FALSE.",
  },

  // Questions 7-9: Matching Sentence Endings
  {
    id: 7,
    questionNumber: 7,
    passageNumber: 1,
    questionType: "MATCHING_SENTENCE_ENDINGS",
    rendererType: "MATCHING_SELECT",
    questionText: "Structured domains made the practice-centred claim persuasive partly because",
    correctAnswer: "A",
    evidence: "expertise-p2",
    evidenceText:
      "structured domains of this kind offer exceptionally clean conditions for measuring both practice and skill",
    explanationVi:
      "Bài đọc nói các lĩnh vực có cấu trúc rõ ràng cho phép đo lường luyện tập và kỹ năng một cách chính xác, nên phần kết thúc đúng là A.",
  },
  {
    id: 8,
    questionNumber: 8,
    passageNumber: 1,
    questionType: "MATCHING_SENTENCE_ENDINGS",
    rendererType: "MATCHING_SELECT",
    questionText: "When the same claim was tested across a wider range of fields, researchers found that",
    correctAnswer: "C",
    evidence: "expertise-p3",
    evidenceText:
      "the relationship between practice and performance proved far less uniform than the original findings had implied",
    explanationVi:
      "Bài đọc nói mối quan hệ giữa luyện tập và thành tích không đồng nhất, khác nhau đáng kể giữa các lĩnh vực, nên phần kết thúc đúng là C.",
  },
  {
    id: 9,
    questionNumber: 9,
    passageNumber: 1,
    questionType: "MATCHING_SENTENCE_ENDINGS",
    rendererType: "MATCHING_SELECT",
    questionText:
      "The finding that people with similar amounts of practice can reach different skill levels implies that",
    correctAnswer: "E",
    evidence: "expertise-p4",
    evidenceText:
      "practice quantity, on its own, leaves a meaningful portion of the difference between individuals unaccounted for",
    explanationVi:
      "Bài đọc nói lượng luyện tập, tự nó, không giải thích được toàn bộ sự khác biệt giữa các cá nhân, nên phần kết thúc đúng là E.",
  },

  // Questions 10-12: Summary Completion
  {
    id: 10,
    questionNumber: 10,
    passageNumber: 1,
    questionType: "SUMMARY_COMPLETION",
    rendererType: "TEXT_INPUT",
    questionText: "in some ______, rule-governed fields the connection remained strong",
    correctAnswer: "structured",
    evidence: "expertise-p3",
    evidenceText: "In some structured, rule-governed domains",
    explanationVi: "Từ cần điền là structured, theo cụm 'In some structured, rule-governed domains'.",
  },
  {
    id: 11,
    questionNumber: 11,
    passageNumber: 1,
    questionType: "SUMMARY_COMPLETION",
    rendererType: "TEXT_INPUT",
    questionText: "revealing individual ______ that the amount of practice alone could not explain",
    correctAnswer: "differences",
    evidence: "expertise-p4",
    evidenceText: "Researchers documented individual differences that persisted",
    explanationVi: "Từ cần điền là differences, theo cụm 'individual differences that persisted'.",
  },
  {
    id: 12,
    questionNumber: 12,
    passageNumber: 1,
    questionType: "SUMMARY_COMPLETION",
    rendererType: "TEXT_INPUT",
    questionText: "possibly including the ______ of that practice rather than just its quantity",
    correctAnswer: "quality",
    evidence: "expertise-p4",
    evidenceText: "the quality rather than the sheer quantity of practice",
    explanationVi: "Từ cần điền là quality, theo cụm 'the quality rather than the sheer quantity of practice'.",
  },

  // Questions 13-14: Multiple Choice
  {
    id: 13,
    questionNumber: 13,
    passageNumber: 1,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "RADIO_GROUP",
    questionText: "What is the author's main purpose in this passage?",
    options: [
      "A. To prove that innate talent is more important than practice in determining expertise.",
      "B. To trace how a carefully qualified research finding became an oversimplified popular claim, and to argue for restoring its original nuance.",
      "C. To argue that deliberate practice has no meaningful relationship with expertise in any field.",
      "D. To describe one specific research study in detail and evaluate its methodology.",
    ],
    correctAnswer: "B",
    evidence: "expertise-p8",
    evidenceText:
      "from a carefully qualified research finding to a confident popular slogan and back to a more modest, evidence-consistent position",
    explanationVi:
      "Bài đọc theo dõi quá trình một phát hiện nghiên cứu thận trọng bị đơn giản hóa thành khẩu hiệu phổ biến, rồi được điều chỉnh lại cho cân bằng hơn — đáp án đúng là B.",
  },
  {
    id: 14,
    questionNumber: 14,
    passageNumber: 1,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "RADIO_GROUP",
    questionText:
      "Which of the following best describes the relationship between practice quantity and performance, according to the passage?",
    options: [
      "A. Practice quantity is the only factor that reliably predicts performance in every field.",
      "B. Practice quantity has been shown to have no measurable relationship with performance once other factors are considered.",
      "C. Practice quantity is an important influence on performance, but on its own it does not fully explain the differences between individuals.",
      "D. Practice quantity matters only in fields such as music and chess, and has no relevance elsewhere.",
    ],
    correctAnswer: "C",
    evidence: "expertise-p7",
    evidenceText:
      "Practice therefore remains close to a necessary condition for reaching a high level in most fields, even though the evidence no longer supports treating it as a sufficient explanation by itself",
    explanationVi:
      "Bài đọc kết luận luyện tập vẫn gần như là điều kiện cần để đạt trình độ cao, nhưng bằng chứng không còn ủng hộ việc xem đó là lời giải thích đầy đủ — đáp án đúng là C.",
  },
];

export const expertisePracticeQuestionGroups: ReadingQuestionGroup[] = [
  {
    id: "expertise-q1-6",
    passageNumber: 1,
    title: "Questions 1–6",
    questionType: "TRUE_FALSE_NOT_GIVEN",
    rendererType: "SELECT",
    instruction: "Do the following statements agree with the information given in the passage?",
    questionIds: [1, 2, 3, 4, 5, 6],
    targetId: "expertise-q1-6",
    shouldHighlightSingleQuestion: true,
    options: [
      { value: "TRUE", label: "TRUE" },
      { value: "FALSE", label: "FALSE" },
      { value: "NOT GIVEN", label: "NOT GIVEN" },
    ],
  },
  {
    id: "expertise-q7-9",
    passageNumber: 1,
    title: "Questions 7–9",
    questionType: "MATCHING_SENTENCE_ENDINGS",
    rendererType: "MATCHING_SELECT",
    instruction:
      "Complete each sentence with the correct ending, A-F, below. Write the correct letter A-F in boxes 7-9 on your answer sheet.",
    questionIds: [7, 8, 9],
    targetId: "expertise-q7-9",
    shouldHighlightSingleQuestion: false,
    options: MATCHING_ENDINGS_OPTIONS,
    items: [
      { questionId: 7, label: "Structured domains made the practice-centred claim persuasive partly because" },
      {
        questionId: 8,
        label: "When the same claim was tested across a wider range of fields, researchers found that",
      },
      {
        questionId: 9,
        label: "The finding that people with similar amounts of practice can reach different skill levels implies that",
      },
    ],
  },
  {
    id: "expertise-q10-12",
    passageNumber: 1,
    title: "Questions 10–12",
    questionType: "SUMMARY_COMPLETION",
    rendererType: "TEXT_INPUT",
    instruction: "Complete the summary below.",
    answerLimit: { mode: "WORDS_ONLY", maxWords: 1 },
    questionIds: [10, 11, 12],
    targetId: "expertise-q10-12",
    shouldHighlightSingleQuestion: true,
    summary: {
      textBefore:
        "Later studies examined a wider set of activities and found that practice did not relate to performance in the same way everywhere: in some ",
      blanks: [
        {
          questionId: 10,
          textAfter:
            ", rule-governed fields the connection between practice and performance remained strong, but elsewhere it was much weaker. Researchers separately noticed that people with comparable amounts of practice could still differ in skill, revealing individual ",
        },
        {
          questionId: 11,
          textAfter: " that the amount of practice alone could not explain. This suggested that other factors, possibly including the ",
        },
        {
          questionId: 12,
          textAfter: " of that practice rather than just its quantity, might also play a role.",
        },
      ],
    },
  },
  {
    id: "expertise-q13-14",
    passageNumber: 1,
    title: "Questions 13–14",
    questionType: "MULTIPLE_CHOICE",
    rendererType: "RADIO_GROUP",
    instruction: "Choose the correct letter, A, B, C or D.",
    questionIds: [13, 14],
    targetId: "expertise-q13-14",
    shouldHighlightSingleQuestion: true,
  },
];
