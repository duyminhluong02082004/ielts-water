import { Suspense } from "react";
import type { Metadata } from "next";
import { ResetPasswordForm } from "../../components/auth/ResetPasswordForm";
import { ProductShell } from "../../components/layout/ProductShell";

export const metadata: Metadata = {
  title: "Đặt lại mật khẩu | IELTS Water",
};

export default function Page() {
  return (
    <ProductShell>
      <Suspense fallback={null}>
        <ResetPasswordForm />
      </Suspense>
    </ProductShell>
  );
}
