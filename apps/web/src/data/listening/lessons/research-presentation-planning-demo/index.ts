import type { ListeningLesson } from "../../../../types/listening.types";

// Listening demo #3 — Section 3-style: an academic conversation between two
// students planning a joint presentation. Original writing, not a real
// IELTS test. Speakers are labelled by role, in Vietnamese, matching the
// convention lesson #1 (community-centre-enrolment-demo) already
// established — not by an invented English name.

const script = [
  { speaker: "Sinh viên A", text: "Hi Daniel, have you had a chance to look at the reading list for our presentation yet?" },
  {
    speaker: "Sinh viên B",
    text: "A little bit. I think we should focus on renewable energy adoption in cities, like we talked about last week.",
  },
  {
    speaker: "Sinh viên A",
    text: "Yeah, I agree. Should we split it into two parts — you do the case studies, and I'll cover the background theory?",
  },
  { speaker: "Sinh viên B", text: "That sounds fair. How long does the presentation need to be, again?" },
  { speaker: "Sinh viên A", text: "Fifteen minutes total, so about seven or eight minutes each." },
  {
    speaker: "Sinh viên B",
    text: "Okay. I found a really useful book in the library — it's called 'Cities and the Energy Transition'. It's on the third floor, in the environmental studies section.",
  },
  { speaker: "Sinh viên A", text: "Great, I'll borrow it after this. When's the presentation actually due?" },
  { speaker: "Sinh viên B", text: "It's on the twentieth of November, during our regular seminar slot." },
  { speaker: "Sinh viên A", text: "Right. Should we meet again before then to practise?" },
  {
    speaker: "Sinh viên B",
    text: "Definitely. How about the Wednesday before, in the library study room? We'd need to book it in advance, though.",
  },
  {
    speaker: "Sinh viên A",
    text: "Good idea. I'll email Dr. Patel to check if we can get some feedback on our slides beforehand too.",
  },
  {
    speaker: "Sinh viên B",
    text: "Perfect. I think if we both finish our sections by the tenth, we'll have plenty of time to rehearse.",
  },
];

const questions: ListeningLesson["questions"] = [
  {
    id: 1,
    questionNumber: 1,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "SELECT",
    questionText: "What will Daniel focus on in the presentation?",
    options: ["Background theory", "Case studies", "Library research methods"],
    correctAnswer: "Case studies",
    explanationVi:
      "Sinh viên A đề nghị: \"you do the case studies, and I'll cover the background theory\" — Daniel làm phần case studies.",
  },
  {
    id: 2,
    questionNumber: 2,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "SELECT",
    questionText: "How long should the whole presentation be?",
    options: ["7 minutes", "10 minutes", "15 minutes"],
    correctAnswer: "15 minutes",
    explanationVi: "Sinh viên A nói: \"Fifteen minutes total\" — tổng cộng 15 phút.",
  },
  {
    id: 3,
    questionNumber: 3,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "SELECT",
    questionText: "Where in the library is the recommended book located?",
    options: ["Ground floor", "Third floor", "Reference section only"],
    correctAnswer: "Third floor",
    explanationVi: "Sinh viên B nói: \"It's on the third floor\" — cuốn sách ở tầng ba.",
  },
  {
    id: 4,
    questionNumber: 4,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "Book title: 'Cities and the Energy ___'",
    correctAnswer: "Transition",
    explanationVi:
      "Sinh viên B nhắc tên sách: \"Cities and the Energy Transition\" — từ còn thiếu là Transition.",
  },
  {
    id: 5,
    questionNumber: 5,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "What date in November is the presentation due? (chỉ nhập số ngày)",
    correctAnswer: "20",
    explanationVi:
      "Sinh viên B nói: \"It's on the twentieth of November\" — ngày 20 tháng 11.",
  },
  {
    id: 6,
    questionNumber: 6,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "They plan to meet in the library ___ room.",
    correctAnswer: "study",
    explanationVi: "Sinh viên B nói: \"in the library study room\" — phòng học nhóm (study room).",
  },
  {
    id: 7,
    questionNumber: 7,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "They aim to finish their sections by the ___ (chỉ nhập số ngày trong tháng).",
    correctAnswer: "10",
    explanationVi:
      "Sinh viên B nói: \"finish our sections by the tenth\" — hoàn thành phần của mình trước ngày 10.",
  },
];

export const researchPresentationPlanningListeningDemo: ListeningLesson = {
  testId: "research-presentation-planning-demo",
  title: "Planning a Research Presentation",
  subtitle: "IELTS Listening · Section 3-style · Demo Lesson",
  examType: "IELTS",
  skill: "LISTENING",
  status: "PUBLISHED",
  estimatedTimeMinutes: 5,
  timeLimitMinutes: 5,
  topic: "Academic Life",
  difficulty: "Band 6.0-7.5",
  source: "Teacher-created Demo",
  script,
  questions,
};
