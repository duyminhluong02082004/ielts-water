import type { Metadata } from "next";
import { InsightsPage } from "../../../components/progress/InsightsPage";

export const metadata: Metadata = {
  title: "Phân tích lỗi sai | IELTS Water",
  description: "Bạn hay sai dạng câu nào, lỗi nào lặp lại, và nên luyện gì tiếp — từ chính các bài bạn đã làm.",
};

export default function Page() {
  return <InsightsPage />;
}
