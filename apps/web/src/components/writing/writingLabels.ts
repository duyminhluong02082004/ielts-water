import type {
  WritingPrompt,
  WritingTask1Category,
  WritingTask2Category,
  WritingTopic,
} from "../../types/writing.types";

// Learner-facing Vietnamese for every enum a prompt carries. Kept in one
// place so the list page and the workspace never disagree, and so no
// internal identifier ("OPINION", "LINE_GRAPH") ever reaches a learner —
// the same rule Reading follows for "Đoạn 1", never "p1".

const TASK_2_CATEGORY_LABELS: Record<WritingTask2Category, string> = {
  OPINION: "Nêu quan điểm",
  DISCUSSION: "Bàn luận hai quan điểm",
  PROBLEM_SOLUTION: "Nguyên nhân & giải pháp",
  ADVANTAGE_DISADVANTAGE: "Ưu điểm & nhược điểm",
  TWO_PART: "Hai câu hỏi",
};

const TASK_1_CATEGORY_LABELS: Record<WritingTask1Category, string> = {
  LINE_GRAPH: "Biểu đồ đường",
  BAR_CHART: "Biểu đồ cột",
  TABLE: "Bảng số liệu",
  PIE_CHART: "Biểu đồ tròn",
  PROCESS: "Sơ đồ quy trình",
  MAP: "Bản đồ",
  MIXED: "Nhiều biểu đồ",
};

const TOPIC_LABELS: Record<WritingTopic, string> = {
  Education: "Giáo dục",
  Environment: "Môi trường",
  Technology: "Công nghệ",
  Health: "Sức khoẻ",
  Society: "Xã hội",
  Work: "Công việc",
  Cities: "Đô thị",
};

export function getCategoryLabel(prompt: WritingPrompt): string {
  if (prompt.task === 1) return TASK_1_CATEGORY_LABELS[prompt.category];

  const base = TASK_2_CATEGORY_LABELS[prompt.category];
  if (prompt.category === "ADVANTAGE_DISADVANTAGE" && prompt.variant) {
    return prompt.variant === "OUTWEIGH"
      ? `${base} — cần phán quyết`
      : `${base} — không cần phán quyết`;
  }
  return base;
}

export function getTopicLabel(topic: WritingTopic): string {
  return TOPIC_LABELS[topic];
}

export function getTaskLabel(task: 1 | 2): string {
  return task === 1 ? "Task 1" : "Task 2";
}
