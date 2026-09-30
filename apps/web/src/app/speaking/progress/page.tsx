import type { Metadata } from "next";
import { SpeakingProgressPage } from "../../../components/speaking/SpeakingProgressPage";

export const metadata: Metadata = {
  title: "Tiến độ Speaking | IELTS Water",
  description: "Số phiên luyện, số bản ghi và thời lượng nói của bạn.",
};

export default function Page() {
  return <SpeakingProgressPage />;
}
