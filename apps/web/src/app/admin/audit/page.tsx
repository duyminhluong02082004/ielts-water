import type { Metadata } from "next";
import { AdminAuditPage } from "../../../components/admin/AdminAuditPage";

export const metadata: Metadata = { title: "Nhật ký | IELTS Water", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ target?: string }> }) {
  const { target } = await searchParams;
  return <AdminAuditPage initialTarget={target ?? ""} />;
}
