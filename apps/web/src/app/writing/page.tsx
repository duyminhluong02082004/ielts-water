import type { Metadata } from "next";
import { WritingListPage } from "../../components/writing/WritingListPage";

export const metadata: Metadata = {
  title: "Luyện viết | IELTS Water",
  description:
    "Luyện IELTS Writing Task 1 và Task 2 trong điều kiện thi thật, bài được lưu tự động.",
};

export default function Page() {
  return <WritingListPage />;
}
