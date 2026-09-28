import type { Metadata } from "next";
import { ListeningListPage } from "../../components/listening/ListeningListPage";

export const metadata: Metadata = {
  title: "Listening | IELTS Water",
  description: "Luyện nghe IELTS — audio đọc trực tiếp bằng trình duyệt, chưa cần giọng thu âm thật.",
};

export default function Page() {
  return <ListeningListPage />;
}
