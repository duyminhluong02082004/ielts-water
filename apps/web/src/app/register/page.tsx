import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthForm } from "../../components/auth/AuthForm";
import { ProductShell } from "../../components/layout/ProductShell";

export const metadata: Metadata = {
  title: "Tạo tài khoản | IELTS Water",
};

export default function Page() {
  return (
    <ProductShell>
      <Suspense fallback={null}>
        <AuthForm mode="register" />
      </Suspense>
    </ProductShell>
  );
}
