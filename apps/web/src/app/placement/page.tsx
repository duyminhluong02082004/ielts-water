import type { Metadata } from "next";
import { PlacementPage } from "../../components/placement/PlacementPage";

export const metadata: Metadata = {
  title: "Mục tiêu & kiểm tra đầu vào | IELTS Water",
  description: "Đặt band mục tiêu và làm bài kiểm tra đầu vào khoảng 30 phút để biết trình độ Reading và Listening hiện tại.",
};

export default function Page() {
  return <PlacementPage />;
}
