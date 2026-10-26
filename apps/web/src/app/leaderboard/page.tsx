import type { Metadata } from "next";
import { LeaderboardPage } from "../../components/arena/LeaderboardPage";

export const metadata: Metadata = {
  title: "Bảng xếp hạng | IELTS Water",
  description: "Bảng xếp hạng Elo chung từ các trận xếp hạng trong IELTS Arena.",
};

export default function Page() {
  return <LeaderboardPage />;
}
