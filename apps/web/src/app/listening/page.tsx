import type { Metadata } from "next";
import { Suspense } from "react";
import { ListeningListPage } from "../../components/listening/ListeningListPage";

export const metadata: Metadata = {
  title: "Listening | IELTS Water",
  description: "Luyện nghe IELTS — audio đọc trực tiếp bằng trình duyệt, chưa cần giọng thu âm thật.",
};

export default function Page() {
  // ListeningListPage reads the ?type= filter from the URL, which needs a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <ListeningListPage />
    </Suspense>
  );
}
