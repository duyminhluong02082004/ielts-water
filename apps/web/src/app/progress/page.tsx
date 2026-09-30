import type { Metadata } from "next";
import { ProgressPage } from "../../components/progress/ProgressPage";

export const metadata: Metadata = {
  title: "Tiến độ học tập | IELTS Water",
  description: "Tiến độ Listening, Writing và Speaking của bạn, tổng hợp từ những bài bạn đã làm.",
};

export default function Page() {
  return <ProgressPage />;
}
