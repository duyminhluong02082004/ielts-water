import type { Metadata } from "next";
import { AdminAppealsPage } from "../../../components/admin/AdminAppealsPage";

export const metadata: Metadata = { title: "Khiếu nại tài khoản | IELTS Water", robots: { index: false } };

export default function Page() {
  return <AdminAppealsPage />;
}
