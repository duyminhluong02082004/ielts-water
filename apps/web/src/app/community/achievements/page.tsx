import type { Metadata } from "next";
import { AchievementsPage } from "../../../components/community/AchievementsPage";

export const metadata: Metadata = {
  title: "Thành tích | Cộng đồng IELTS Water",
  description: "Thành tích được tính từ chính kết quả luyện tập của bạn.",
};

export default function Page() {
  return <AchievementsPage />;
}
