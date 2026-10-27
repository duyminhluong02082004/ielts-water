import type { Metadata } from "next";
import { AdminPaymentsPage } from "../../../components/tutors/AdminPaymentsPage";

export const metadata: Metadata = {
  title: "Thanh toán | IELTS Water",
  robots: { index: false },
};

export default function Page() {
  return <AdminPaymentsPage />;
}
