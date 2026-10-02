import type { Metadata } from "next";
import { SpeakingMockTestListPage } from "../../../components/speaking/SpeakingMockTestListPage";

export const metadata: Metadata = {
  title: "Thi Speaking với giám khảo AI | IELTS Water",
  description: "Thi IELTS Speaking bằng giọng nói với giám khảo AI: được hỏi thêm dựa trên chính câu trả lời của bạn.",
};

export default function Page() {
  return <SpeakingMockTestListPage examiner />;
}
