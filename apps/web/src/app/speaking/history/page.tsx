import type { Metadata } from "next";
import { SpeakingHistoryPage } from "../../../components/speaking/SpeakingHistoryPage";

export const metadata: Metadata = {
  title: "Lịch sử Speaking | IELTS Water",
  description: "Các phiên luyện Speaking và bài thi thử bạn đã hoàn thành.",
};

export default function Page() {
  return <SpeakingHistoryPage />;
}
