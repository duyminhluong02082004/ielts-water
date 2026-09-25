import type { Metadata } from "next";
import { ForgotPasswordForm } from "../../components/auth/ForgotPasswordForm";
import { ProductShell } from "../../components/layout/ProductShell";

export const metadata: Metadata = {
  title: "Quên mật khẩu | IELTS Water",
};

export default function Page() {
  return (
    <ProductShell>
      <ForgotPasswordForm />
    </ProductShell>
  );
}
