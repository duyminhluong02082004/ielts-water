import type { Metadata } from "next";
import { SpeakingListPage } from "../../components/speaking/SpeakingListPage";

export const metadata: Metadata = {
  title: "Luyện nói | IELTS Water",
  description: "Luyện IELTS Speaking Part 1, Part 2, Part 3 và thi thử đầy đủ — ghi âm, nghe lại và tự đánh giá.",
};

export default function Page() {
  return <SpeakingListPage />;
}
