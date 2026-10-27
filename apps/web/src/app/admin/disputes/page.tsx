import type { Metadata } from "next";
import { AdminDisputesPage } from "../../../components/tutors/AdminDisputesPage";

export const metadata: Metadata = {
  title: "Báo cáo sự cố | IELTS Water",
  robots: { index: false },
};

export default function Page() {
  return <AdminDisputesPage />;
}
