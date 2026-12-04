import type { Metadata } from "next";
import { AdminOverviewPage } from "../../components/admin/AdminOverviewPage";

export const metadata: Metadata = { title: "Quản trị | IELTS Water", robots: { index: false } };

export default function Page() {
  return <AdminOverviewPage />;
}
