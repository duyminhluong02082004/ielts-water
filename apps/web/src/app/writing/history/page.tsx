import type { Metadata } from "next";
import { WritingHistoryPage } from "../../../components/writing/WritingHistoryPage";

export const metadata: Metadata = {
  title: "Lịch sử bài viết | IELTS Water",
  description: "Toàn bộ bài Writing bạn đã nộp, từ mọi đề, mới nhất trước.",
};

export default function Page() {
  return <WritingHistoryPage />;
}
