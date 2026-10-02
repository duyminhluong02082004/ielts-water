import { LearningLoop, type LearningLoopStep } from "./LearningLoop";

const pillars: LearningLoopStep[] = [
  {
    label: "Luyện",
    title: "Luyện như một bài thi",
    detail: "Làm bài đúng format, đúng thời gian và đúng áp lực của phòng thi thật.",
  },
  {
    label: "Hiểu",
    title: "Hiểu vì sao mình sai",
    detail: "Evidence, lời giải và phần ngôn ngữ khó được giải thích ngay tại câu bạn làm sai.",
  },
  {
    label: "Học lại",
    title: "Học lại phần còn yếu",
    detail: "Giữ lại từ vựng và kiến thức quan trọng để lần luyện tiếp theo tốt hơn.",
  },
];

// Three learner-value pillars, not a feature list — the answer to "why
// IELTS Water and not a plain answer-checking site," right after the Hero.
// Drawn as the learning loop, so it reads at a glance: practise → see why
// it was wrong → learn it again → practise better.
export function HomeValueProposition() {
  return <LearningLoop steps={pillars} returnLabel="Luyện tiếp — tốt hơn lần trước" pace="brisk" />;
}
