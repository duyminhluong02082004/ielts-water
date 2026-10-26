import type { Metadata } from "next";
import { ModerationQueuePage } from "../../../components/community/ModerationQueuePage";

export const metadata: Metadata = {
  title: "Kiểm duyệt | IELTS Water",
  robots: { index: false },
};

export default function Page() {
  return <ModerationQueuePage />;
}
