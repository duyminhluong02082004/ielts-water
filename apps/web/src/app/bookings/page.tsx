import type { Metadata } from "next";
import { MyBookingsPage } from "../../components/tutors/MyBookingsPage";

export const metadata: Metadata = {
  title: "Buổi học của tôi | IELTS Water",
  robots: { index: false },
};

export default function Page() {
  return <MyBookingsPage />;
}
