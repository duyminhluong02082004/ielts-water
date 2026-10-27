import type { Metadata } from "next";
import { TutorDirectoryPage } from "../../components/tutors/TutorDirectoryPage";

export const metadata: Metadata = {
  title: "Tutor IELTS | IELTS Water",
  description: "Tutor IELTS đã xác minh danh tính và được kiểm tra kết quả IELTS.",
};

export default function Page() {
  return <TutorDirectoryPage />;
}
