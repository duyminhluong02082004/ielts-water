import type { Metadata } from "next";
import { SpeakingMockTestListPage } from "../../../components/speaking/SpeakingMockTestListPage";

export const metadata: Metadata = {
  title: "Thi thử Speaking | IELTS Water",
  description: "Làm bài thi IELTS Speaking đầy đủ Part 1, Part 2 và Part 3.",
};

export default function Page() {
  return <SpeakingMockTestListPage />;
}
