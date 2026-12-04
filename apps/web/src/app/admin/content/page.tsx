import type { Metadata } from "next";
import { AdminContentPage } from "../../../components/admin/AdminContentPage";

export const metadata: Metadata = { title: "Nội dung | IELTS Water", robots: { index: false } };

export default function Page() {
  return <AdminContentPage />;
}
