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
// "available" and add href. DestinationCard already renders both
// states and the Skills/Learning Tools sections just map over these
// arrays, so shipping Listening (for example) later is a data change
// here, not a Homepage restructure.
export const skillDestinations: Destination[] = [
  {
    id: "reading",
    label: "Reading",
    status: "available",
    href: "/reading",
    description:
      "Làm bài Reading có timer, submit, review đáp án, sau đó học lại bằng explanation, evidence và vocabulary cards.",
    icon: "📖",
  },
  {
    id: "listening",
    label: "Listening",
    status: "comingSoon",
    description:
      "Luyện nghe với transcript đồng bộ, highlight theo câu và câu hỏi theo chuẩn IELTS.",
    icon: "🎧",
  },
  {
    id: "writing",
    label: "Writing",
    status: "comingSoon",
    description:
      "Luyện Task 1 và Task 2 với phản hồi chi tiết theo tiêu chí chấm điểm IELTS.",
    icon: "✍️",
  },
  {
    id: "speaking",
    label: "Speaking",
    status: "comingSoon",
    description:
      "Luyện nói theo 3 phần thi, kèm gợi ý từ vựng và cấu trúc câu trả lời.",
    icon: "🗣️",
  },
];

// Personal-learning surfaces, not IELTS skills — kept as a separate
// list so they never get grouped or labelled alongside Reading/
// Listening/Writing/Speaking.
export const learningToolDestinations: Destination[] = [
  {
    id: "vocabulary",
    label: "Vocabulary",
    status: "comingSoon",
    description:
      "Từ vựng đã lưu từ mọi bài học, ôn lại theo chủ đề, level và mức độ đã nhớ.",
    icon: "🔤",
  },
  {
    id: "progress",
    label: "Progress",
    status: "comingSoon",
    description:
      "Theo dõi điểm số, dạng câu hay sai và tiến độ luyện tập theo thời gian.",
    icon: "📈",
  },
];
