import type { Metadata } from "next";
import { AppealPage } from "../../components/auth/AppealPage";
import { ProductShell } from "../../components/layout/ProductShell";

export const metadata: Metadata = { title: "Khiếu nại tài khoản | IELTS Water", robots: { index: false } };

export default function Page() {
  return (
    <ProductShell>
      <AppealPage />
    </ProductShell>
  );
}
