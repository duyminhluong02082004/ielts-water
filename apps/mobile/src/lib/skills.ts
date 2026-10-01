import type { IconName } from "../components/Icon";

export type SkillId = "READING" | "LISTENING" | "WRITING" | "SPEAKING";

/** The four IELTS skills as the website's destinations config describes them. */
export const SKILLS: { id: SkillId; label: string; icon: IconName; description: string; webPath: string; tint: string }[] = [
  { id: "READING", label: "Reading", icon: "reading", description: "Luyện đúng format. Hiểu câu làm bạn mất điểm. Học lại phần còn yếu.", webPath: "/reading", tint: "#e0f7fa" },
  { id: "LISTENING", label: "Listening", icon: "listening", description: "Nghe kỹ hơn, nhận ra đoạn mình bỏ lỡ và học lại thay vì chỉ xem đáp án.", webPath: "/listening", tint: "#ede9fe" },
  { id: "WRITING", label: "Writing", icon: "writing", description: "Luyện Task 1 và Task 2, chấm theo 4 tiêu chí bằng AI.", webPath: "/writing", tint: "#ffedd5" },
  { id: "SPEAKING", label: "Speaking", icon: "speaking", description: "Luyện phản xạ, ghi âm câu trả lời và nhận phản hồi phát âm.", webPath: "/speaking", tint: "#ffe4e6" },
];

export function formatStudyTime(seconds: number): string {
  if (seconds < 60) return `${Math.max(0, Math.round(seconds))} giây`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} giờ ${rest} phút` : `${hours} giờ`;
}
