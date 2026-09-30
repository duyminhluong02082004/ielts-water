import type { ProgressHistoryItem, ProgressSkill } from "../../lib/api/progressClient";

// Per-skill identity, matching the homepage's skill themes (Reading aqua,
// Listening lavender, Writing peach, Speaking rose).
export const SKILL_META: Record<ProgressSkill, { label: string; href: string; bar: string; soft: string; text: string; swatch: string }> = {
  READING: { label: "Reading", href: "/reading", bar: "bg-cyan-500", soft: "bg-cyan-50", text: "text-cyan-800", swatch: "#06b6d4" },
  LISTENING: { label: "Listening", href: "/listening", bar: "bg-violet-500", soft: "bg-violet-50", text: "text-violet-800", swatch: "#8b5cf6" },
  WRITING: { label: "Writing", href: "/writing", bar: "bg-orange-400", soft: "bg-orange-50", text: "text-orange-800", swatch: "#fb923c" },
  SPEAKING: { label: "Speaking", href: "/speaking", bar: "bg-rose-500", soft: "bg-rose-50", text: "text-rose-800", swatch: "#f43f5e" },
};

export const SKILL_ORDER: ProgressSkill[] = ["READING", "LISTENING", "WRITING", "SPEAKING"];

/** "45 giây", "12 phút", "2 giờ 5 phút" */
export function formatStudyTime(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined) return "—";
  const seconds = Math.max(0, Math.round(totalSeconds));
  if (seconds < 60) return `${seconds} giây`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    const rest = seconds % 60;
    return rest && minutes < 10 ? `${minutes} phút ${rest} giây` : `${minutes} phút`;
  }
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes ? `${hours} giờ ${restMinutes} phút` : `${hours} giờ`;
}

/** "Vừa xong", "5 phút trước", "2 giờ trước", "Hôm qua", "3 ngày trước", then the date. */
export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  const diffSeconds = Math.round((now.getTime() - then.getTime()) / 1000);
  if (diffSeconds < 60) return "Vừa xong";
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)} phút trước`;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (then.getTime() >= startOfToday) return `${Math.floor(diffSeconds / 3600)} giờ trước`;
  const days = Math.ceil((startOfToday - then.getTime()) / 86_400_000);
  if (days <= 1) return "Hôm qua";
  if (days < 7) return `${days} ngày trước`;
  return then.toLocaleDateString("vi-VN");
}

/** "Listening · Full test", "Writing · Task 2", "Speaking · Part 1" */
export function describeActivity(item: ProgressHistoryItem): string {
  switch (item.kind) {
    case "FULL_TEST":
      return "Làm trọn đề";
    case "SECTION":
      return `Luyện Section ${item.section}`;
    case "TASK":
      return `Task ${item.task}`;
    case "PART":
      return `Part ${item.part}`;
    case "MOCK_TEST":
      return "Full Speaking Test";
    case "LESSON":
      return "Bài Reading";
    default:
      return "Nội dung không còn";
  }
}

/** The short result line, from whatever that skill actually stored. */
export function describeResult(item: ProgressHistoryItem): string {
  if (item.skill === "LISTENING" && item.score !== null && item.maxScore !== null) {
    return `${item.score} / ${item.maxScore} câu đúng`;
  }
  if (item.skill === "WRITING" && item.wordCount !== null) return `Đã nộp · ${item.wordCount} từ`;
  if (item.skill === "SPEAKING") {
    const recordings = item.recordingCount ?? 0;
    return recordings ? `Đã hoàn thành · ${recordings} bản ghi` : "Đã hoàn thành";
  }
  return "Đã hoàn thành";
}

/** Where the learner reviews this attempt, or null when there is no review page. */
export function reviewHref(item: ProgressHistoryItem): string | null {
  if (!item.kind) return null;
  switch (item.skill) {
    case "LISTENING": {
      const slug = item.lessonId.split(":section-")[0];
      return `/listening/${slug}/attempts/${item.attemptId}`;
    }
    case "WRITING":
      return `/writing/${item.lessonId}/submissions/${item.attemptId}`;
    case "SPEAKING":
      return `/speaking/sessions/${item.attemptId}`;
    default:
      return null;
  }
}
