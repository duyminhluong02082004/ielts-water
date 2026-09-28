import type { ListeningLesson } from "../../../../types/listening.types";

// Listening demo #1 — proves the pipeline (original script -> browser TTS
// audio -> question UI -> score) end to end. Original writing, not a real
// IELTS test: a Section 1-style phone enquiry (the most common real
// format — a straightforward transactional call, form-completion heavy),
// deliberately written to exercise both question types this first pass
// supports: MULTIPLE_CHOICE and SHORT_ANSWER (the classic "spell your name
// / read back the number" form-completion task).
//
// "Teacher-created Demo" source label matches the convention
// reading.constants.ts already uses for this repo's own authored demo
// content — same honesty rule: not a real Cambridge/IELTS recording, never
// presented as one.

const script = [
  { speaker: "Nhân viên", text: "Good morning, Sunnydale Community Centre, how can I help you?" },
  { speaker: "Người gọi", text: "Hi, I'd like to find out about your pottery classes, please." },
  {
    speaker: "Nhân viên",
    text: "Of course. We currently have two pottery courses running — a beginner course on Tuesday evenings, and an intermediate one on Saturday mornings.",
  },
  { speaker: "Người gọi", text: "I've never done pottery before, so the beginner one sounds right for me." },
  {
    speaker: "Nhân viên",
    text: "Great choice. That class runs every Tuesday from six to eight in the evening, starting on the fourteenth of October.",
  },
  { speaker: "Người gọi", text: "And how much does it cost?" },
  {
    speaker: "Nhân viên",
    text: "It's forty-five pounds for a six-week course, and that includes all the clay and materials.",
  },
  { speaker: "Người gọi", text: "That's not bad. Can I book a place now?" },
  { speaker: "Nhân viên", text: "Yes, I just need a few details. Can I take your full name, please?" },
  { speaker: "Người gọi", text: "It's Michael Harrington." },
  { speaker: "Nhân viên", text: "Could you spell your surname for me?" },
  { speaker: "Người gọi", text: "Yes, it's H-A-R-R-I-N-G-T-O-N." },
  { speaker: "Nhân viên", text: "Thank you. And a contact phone number?" },
  { speaker: "Người gọi", text: "Zero seven nine one two, double three four, five six one." },
  {
    speaker: "Nhân viên",
    text: "Perfect. We'll send a confirmation email once the deposit is paid. Is ten pounds today okay, with the rest due on the first class?",
  },
  { speaker: "Người gọi", text: "Yes, that's fine." },
  { speaker: "Nhân viên", text: "Wonderful. We look forward to seeing you on the fourteenth." },
];

const questions: ListeningLesson["questions"] = [
  {
    id: 1,
    questionNumber: 1,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "SELECT",
    questionText: "What day does the beginner pottery class run on?",
    options: ["Monday", "Tuesday", "Saturday"],
    correctAnswer: "Tuesday",
    explanationVi:
      "Nhân viên nói: \"a beginner course on Tuesday evenings\" — lớp cơ bản học vào tối thứ Ba.",
  },
  {
    id: 2,
    questionNumber: 2,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "SELECT",
    questionText: "How long does the course last?",
    options: ["4 weeks", "6 weeks", "8 weeks"],
    correctAnswer: "6 weeks",
    explanationVi:
      "Nhân viên nói: \"forty-five pounds for a six-week course\" — khoá học kéo dài 6 tuần.",
  },
  {
    id: 3,
    questionNumber: 3,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "SELECT",
    questionText: "When does the course start?",
    options: ["4th October", "14th October", "24th October"],
    correctAnswer: "14th October",
    explanationVi:
      "Nhân viên nói: \"starting on the fourteenth of October\" — khoá học bắt đầu ngày 14 tháng 10.",
  },
  {
    id: 4,
    questionNumber: 4,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "Surname:",
    correctAnswer: "Harrington",
    explanationVi:
      "Người gọi đánh vần: \"H-A-R-R-I-N-G-T-O-N\" — họ của người đăng ký là Harrington.",
  },
  {
    id: 5,
    questionNumber: 5,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "Course fee: £",
    correctAnswer: "45",
    explanationVi: "Nhân viên nói: \"forty-five pounds for a six-week course\" — học phí là 45 bảng.",
  },
  {
    id: 6,
    questionNumber: 6,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "Deposit required today: £",
    correctAnswer: "10",
    explanationVi:
      "Nhân viên nói: \"Is ten pounds today okay\" — tiền đặt cọc cần trả hôm nay là 10 bảng.",
  },
  {
    id: 7,
    questionNumber: 7,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "Contact phone number:",
    correctAnswer: "07912334561",
    explanationVi:
      "Người gọi đọc: \"zero seven nine one two, double three four, five six one\" → 07912 334 561.",
  },
];

export const communityCentreEnrolmentListeningDemo: ListeningLesson = {
  testId: "community-centre-enrolment-demo",
  title: "Community Centre Course Enrolment",
  subtitle: "IELTS Listening · Section 1-style · Demo Lesson",
  examType: "IELTS",
  skill: "LISTENING",
  status: "PUBLISHED",
  estimatedTimeMinutes: 5,
  timeLimitMinutes: 5,
  topic: "Everyday Life",
  difficulty: "Band 5.0-6.5",
  source: "Teacher-created Demo",
  script,
  questions,
};
