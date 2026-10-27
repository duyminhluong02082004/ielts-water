import type { Metadata } from "next";
import { TutorReviewPage } from "../../../components/tutors/TutorReviewPage";

export const metadata: Metadata = {
  title: "Duyệt tutor | IELTS Water",
  robots: { index: false },
};

export default function Page() {
  return <TutorReviewPage />;
}
