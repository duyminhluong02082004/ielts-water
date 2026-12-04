import type { Metadata } from "next";
import { AdminUsersPage } from "../../../components/admin/AdminUsersPage";

export const metadata: Metadata = { title: "Người dùng | IELTS Water", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  return <AdminUsersPage initialStatus={status === "suspended" || status === "banned" || status === "deactivated" || status === "active" ? status : ""} />;
}
