import type { ListeningLesson } from "../../../../types/listening.types";

// Listening demo #2 — Section 2-style: a single-speaker monologue (a guide
// introducing a public facility), the classic "opening times, prices,
// booking a tour" format. Original writing, not a real IELTS test. No
// `speaker` on any line — a monologue doesn't need one (see
// ListeningScriptLine's own comment).

const script = [
  {
    text: "Good morning, everyone, and welcome to the new Riverside Park Visitor Centre. My name's Helen, and I'll be your guide for today's introduction to what we offer here.",
  },
  {
    text: "The Visitor Centre first opened to the public back in March, and since then we've welcomed more than ten thousand visitors.",
  },
  { text: "We're open every day except Mondays, from nine in the morning until five in the afternoon." },
  {
    text: "On the ground floor, you'll find our exhibition hall, which has free entry, and a small gift shop selling locally made crafts.",
  },
  {
    text: "Upstairs, there's a café overlooking the river, and an activity room used for children's workshops on Saturday mornings.",
  },
  {
    text: "If you'd like to join one of our guided walks, they run every Tuesday and Thursday at half past ten, and last around ninety minutes.",
  },
  {
    text: "A single guided walk costs six pounds for an adult, but we also offer an annual family pass for thirty-two pounds, which covers up to two adults and three children.",
  },
  {
    text: "To book a guided walk, you can call our reception, or simply sign up at the front desk when you arrive.",
  },
  {
    text: "Finally, please remember that dogs are welcome in the park itself, but they're not permitted inside the exhibition hall.",
  },
];

const questions: ListeningLesson["questions"] = [
  {
    id: 1,
    questionNumber: 1,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "SELECT",
    questionText: "Which day is the Visitor Centre closed?",
    options: ["Monday", "Tuesday", "Sunday"],
    correctAnswer: "Monday",
    explanationVi: "Người hướng dẫn nói: \"open every day except Mondays\" — trung tâm đóng cửa vào thứ Hai.",
  },
  {
    id: 2,
    questionNumber: 2,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "SELECT",
    questionText: "What is on the ground floor?",
    options: ["A café", "An exhibition hall", "An activity room"],
    correctAnswer: "An exhibition hall",
    explanationVi:
      "Người hướng dẫn nói: \"On the ground floor, you'll find our exhibition hall\" — tầng trệt có khu triển lãm.",
  },
  {
    id: 3,
    questionNumber: 3,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "SELECT",
    questionText: "When is the activity room used for children's workshops?",
    options: ["Saturday mornings", "Sunday afternoons", "Tuesday evenings"],
    correctAnswer: "Saturday mornings",
    explanationVi:
      "Người hướng dẫn nói: \"an activity room used for children's workshops on Saturday mornings\" — sáng thứ Bảy.",
  },
  {
    id: 4,
    questionNumber: 4,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "A guided walk lasts around ___ minutes.",
    correctAnswer: "90",
    explanationVi: "Người hướng dẫn nói: \"last around ninety minutes\" — khoảng 90 phút.",
  },
  {
    id: 5,
    questionNumber: 5,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "Cost of a single guided walk: £",
    correctAnswer: "6",
    explanationVi: "Người hướng dẫn nói: \"costs six pounds for an adult\" — 6 bảng.",
  },
  {
    id: 6,
    questionNumber: 6,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "Cost of the annual family pass: £",
    correctAnswer: "32",
    explanationVi:
      "Người hướng dẫn nói: \"an annual family pass for thirty-two pounds\" — 32 bảng một năm.",
  },
  {
    id: 7,
    questionNumber: 7,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "The family pass covers up to two adults and how many children?",
    correctAnswer: "3",
    explanationVi:
      "Người hướng dẫn nói: \"up to two adults and three children\" — tối đa 3 trẻ em.",
  },
];

export const riversideParkVisitorCentreListeningDemo: ListeningLesson = {
  testId: "riverside-park-visitor-centre-demo",
  title: "Riverside Park Visitor Centre",
  subtitle: "IELTS Listening · Section 2-style · Demo Lesson",
  examType: "IELTS",
  skill: "LISTENING",
  status: "PUBLISHED",
  estimatedTimeMinutes: 5,
  timeLimitMinutes: 5,
  topic: "Leisure & Tourism",
  difficulty: "Band 5.5-7.0",
  source: "Teacher-created Demo",
  script,
  questions,
};
