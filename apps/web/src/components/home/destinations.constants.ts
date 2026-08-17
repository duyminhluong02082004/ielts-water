export type DestinationStatus = "available" | "comingSoon";

export type Destination = {
  id: string;
  label: string;
  status: DestinationStatus;
  // Only present when status is "available" — a Coming Soon entry
  // has nothing to link to yet.
  href?: string;
  description: string;
  icon: string;
};

// One config, one place to flip a destination live: change status to
// "available" and add href. DestinationCard, the header nav, the
// mobile menu, and the footer all read from these same two arrays —
// shipping Listening later is a data change here, not a rewrite of
// four separate places that each hard-coded "4 skills, 1 live."
//
// IELTS terminology (Reading/Listening/Writing/Speaking) stays in
// English — it's the exam's own vocabulary and every learner already
// knows it that way. Descriptions are Vietnamese and written for what
// a learner gets, not what the feature does internally.
export const skillDestinations: Destination[] = [
  {
    id: "reading",
    label: "Reading",
    status: "available",
    href: "/reading",
    description:
      "Luyện đúng format IELTS, học lại câu làm mất điểm và hiểu evidence đằng sau mỗi đáp án.",
    icon: "📖",
  },
  {
    id: "listening",
    label: "Listening",
    status: "comingSoon",
    description: "Nghe hiểu tốt hơn và học lại đúng đoạn mình bỏ lỡ — không chỉ xem đáp án.",
    icon: "🎧",
  },
  {
    id: "writing",
    label: "Writing",
    status: "comingSoon",
    description: "Luyện Task 1 và Task 2, viết rõ ràng hơn với định hướng cải thiện cụ thể.",
    icon: "✍️",
  },
  {
    id: "speaking",
    label: "Speaking",
    status: "comingSoon",
    description: "Luyện phản xạ, phát triển câu trả lời và nói tự nhiên hơn.",
    icon: "🗣️",
  },
];

// Personal-learning surfaces, not IELTS skills — kept as a separate
// list so they never get grouped or labelled alongside Reading/
// Listening/Writing/Speaking. Labels are Vietnamese, matching the
// system-language direction (these are product concepts, not exam
// terminology).
export const learningToolDestinations: Destination[] = [
  {
    id: "vocabulary",
    label: "Từ vựng",
    status: "comingSoon",
    description: "Lưu và ôn lại từ vựng từ mọi bài học ở một nơi duy nhất.",
    icon: "🔤",
  },
  {
    id: "progress",
    label: "Tiến độ",
    status: "comingSoon",
    description: "Theo dõi quá trình luyện tập và những phần còn cần cải thiện.",
    icon: "📈",
  },
];
