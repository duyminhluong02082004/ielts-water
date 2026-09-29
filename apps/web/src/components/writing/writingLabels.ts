import type {
  WritingAdvantageDisadvantageVariant,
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
  Tourism: "Du lịch",
  Government: "Chính phủ",
  Family: "Gia đình",
};

// A structural subset of WritingPrompt, not the full type — this is
// deliberately loose enough that both a full WritingPrompt (the workspace/
// review pages) and a lighter list-view summary (WritingListPage, which
// doesn't fetch the full prompt just to render a card) can call it.
type CategoryLabelSource =
  | { task: 1; category: WritingTask1Category }
  | { task: 2; category: WritingTask2Category; variant?: WritingAdvantageDisadvantageVariant };

export function getCategoryLabel(prompt: CategoryLabelSource): string {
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

/**
 * A submitted essay's `lessonId` is the prompt's slug (PLAT-02 §3.2 — a
 * content reference, not a key). The Progress/History pages only have this
 * string to show a learner, so this turns "wrt-t2-opinion-choose-where-to-
 * work" into "Task 2 · Opinion choose where to work" rather than exposing
 * the raw slug — same rule as never showing "p1" for a Reading paragraph.
 */
export function getLessonTaskFromId(lessonId: string): 1 | 2 {
  return lessonId.startsWith("wrt-t1-") ? 1 : 2;
}

export function getFriendlyLessonTitle(lessonId: string): string {
  const stripped = lessonId.replace(/^wrt-t[12]-/, "");
  const words = stripped.split("-").filter(Boolean);
  if (words.length === 0) return lessonId;
  return words[0].charAt(0).toUpperCase() + words[0].slice(1) + " " + words.slice(1).join(" ");
}
