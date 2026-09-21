import type { Metadata } from "next";
import { AuthForm } from "../../components/auth/AuthForm";
import { ProductShell } from "../../components/layout/ProductShell";

export const metadata: Metadata = {
  title: "Đăng nhập | IELTS Water",
};

export default function Page() {
  return (
    <ProductShell>
      <AuthForm mode="login" />
    </ProductShell>
  );
}
