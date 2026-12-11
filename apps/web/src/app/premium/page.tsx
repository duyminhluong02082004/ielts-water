import type { Metadata } from "next";
import { PremiumPage } from "../../components/premium/PremiumPage";

export const metadata: Metadata = {
  title: "Premium | IELTS Water",
  description: "Nhiều lượt AI hơn mỗi ngày: giải thích đáp án, chấm Writing và Speaking, hỏi gia sư AI và nhận xét tuần từ AI Coach.",
};

export default function Page() {
  return <PremiumPage />;
}
