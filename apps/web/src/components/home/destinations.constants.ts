export type DestinationStatus = "available" | "comingSoon";

export type DestinationTheme = "aqua" | "lavender" | "peach" | "rose";

export type Destination = {
  id: string;
  label: string;
  status: DestinationStatus;
  // Only present when status is "available" — a Coming Soon entry
  // has nothing to link to yet.
  href?: string;
  description: string;
  icon: string;
  // Per-skill pastel identity. The Homepage cards no longer use it —
  // they share one teal/cyan palette (DestinationCard.module.css) — but
  // it stays as content data. Optional because it's meaningless
  // outside the skills list.
  theme?: DestinationTheme;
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
    description: "Luyện đúng format. Hiểu câu làm bạn mất điểm. Học lại phần còn yếu.",
    icon: "📖",
    theme: "aqua",
  },
  {
    id: "listening",
    label: "Listening",
    status: "available",
    href: "/listening",
    description:
      "Nghe kỹ hơn, nhận ra đoạn mình bỏ lỡ và học lại thay vì chỉ xem đáp án.",
    icon: "🎧",
    theme: "lavender",
  },
  {
    id: "writing",
    label: "Writing",
    status: "available",
    href: "/writing",
    description:
      "Luyện Task 1 và Task 2 để viết rõ hơn, chính xác hơn và có định hướng.",
    icon: "✍️",
    theme: "peach",
  },
  {
    id: "speaking",
    label: "Speaking",
    status: "available",
    href: "/speaking",
    description: "Luyện phản xạ, phát triển ý và xây câu trả lời tự nhiên hơn.",
    icon: "🗣️",
    theme: "rose",
  },
];

// The social side: learning with and against other people. One "Cộng đồng"
// entry in the header opens these, so the four skills stay first in the nav.
export const communityDestinations: Destination[] = [
  {
    id: "community",
    label: "Bảng tin",
    status: "available",
    href: "/community",
    description: "Hỏi đáp, kinh nghiệm và nhật ký học",
    icon: "💬",
  },
  {
    id: "arena",
    label: "Arena",
    status: "available",
    href: "/arena",
    description: "Đấu từ vựng 1v1 trực tiếp",
    icon: "⚔️",
  },
  {
    id: "leaderboard",
    label: "Bảng xếp hạng",
    status: "available",
    href: "/leaderboard",
    description: "Elo của mọi người chơi Arena",
    icon: "🏆",
  },
  {
    id: "tutors",
    label: "Tìm tutor",
    status: "available",
    href: "/tutors",
    description: "Tutor IELTS đã xác minh danh tính",
    icon: "🎓",
  },
  {
    id: "achievements",
    label: "Thành tích",
    status: "available",
    href: "/community/achievements",
    description: "Mốc bạn đã đạt từ kết quả thật",
    icon: "🎖️",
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
    status: "available",
    href: "/vocabulary",
    description: "Lưu và ôn lại từ vựng từ mọi bài học ở một nơi duy nhất.",
    icon: "🔤",
  },
  {
    id: "progress",
    label: "Tiến độ",
    status: "available",
    href: "/progress",
    description: "Theo dõi quá trình luyện tập và những phần còn cần cải thiện.",
    icon: "📈",
  },
];
