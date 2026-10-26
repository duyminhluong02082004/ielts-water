import type { Metadata } from "next";
import { ArenaPage } from "../../components/arena/ArenaPage";

export const metadata: Metadata = {
  title: "IELTS Arena | IELTS Water",
  description: "Đấu từ vựng 1v1 trực tiếp với người học khác và leo bảng xếp hạng Elo.",
};

export default function Page() {
  return <ArenaPage />;
}
