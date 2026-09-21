import type { Metadata } from "next";
import { AccountPage } from "../../components/auth/AccountPage";
import { ProductShell } from "../../components/layout/ProductShell";

export const metadata: Metadata = {
  title: "Tài khoản | IELTS Water",
};

export default function Page() {
  return (
    <ProductShell>
      <AccountPage />
    </ProductShell>
  );
}
