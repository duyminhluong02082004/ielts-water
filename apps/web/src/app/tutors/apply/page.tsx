import type { Metadata } from "next";
import { TutorApplyPage } from "../../../components/tutors/TutorApplyPage";

export const metadata: Metadata = {
  title: "Trở thành tutor | IELTS Water",
  robots: { index: false },
};

export default function Page() {
  return <TutorApplyPage />;
}
