import type { Metadata } from "next";
import { TutorDashboardPage } from "../../../components/tutors/TutorDashboardPage";

export const metadata: Metadata = {
  title: "Trang tutor | IELTS Water",
  robots: { index: false },
};

export default function Page() {
  return <TutorDashboardPage />;
}
