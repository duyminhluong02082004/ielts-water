import type { Metadata } from "next";
import { AdminUserDetailPage } from "../../../../components/admin/AdminUserDetailPage";

export const metadata: Metadata = { title: "Người dùng | IELTS Water", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AdminUserDetailPage id={id} />;
}
