import type { Metadata } from "next";
import { WritingProgressPage } from "../../../components/writing/WritingProgressPage";

export const metadata: Metadata = {
  title: "Tiến độ luyện viết | IELTS Water",
  description: "Theo dõi số bài đã nộp, Task 1/Task 2, và thời gian viết trung bình.",
};

export default function Page() {
  return <WritingProgressPage />;
}
