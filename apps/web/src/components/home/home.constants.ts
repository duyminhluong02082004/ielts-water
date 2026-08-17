// Only real, live destinations get a full feature card. Do not add an
// entry here until its route actually resolves — see AppHeader.tsx
// for the same rule applied to primary navigation.
export const skillCards = [
  {
    title: "Reading Lab",
    label: "Exam + Study Mode",
    href: "/reading",
    description:
      "Làm bài Reading có timer, submit, review đáp án, sau đó học lại bằng explanation, evidence và vocabulary cards.",
    icon: "📖",
    colorClass: "sky",
  },
];

// One subtle line, not a roadmap showcase. Vocabulary and Progress are
// deliberately not named as "skills" alongside Listening/Writing/
// Speaking — they're personal-learning surfaces, not IELTS skills,
// and neither is real yet, so neither gets individual promotion here.
export const comingSoonNote =
  "Sắp có thêm Listening, Writing, Speaking và các công cụ học tập khác.";

export const learningSteps = [
  "Chọn bài Reading và phạm vi ôn tập",
  "Học sâu ở Study Mode nếu cần",
  "Làm bài ở Practice hoặc Exam Mode",
  "Submit và xem điểm",
  "Review đáp án, evidence và explanation",
  "Lưu từ vựng quan trọng vào Lexicon của bài học",
];