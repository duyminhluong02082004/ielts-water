import { Suspense } from "react";
import type { Metadata } from "next";
import { VerifyEmailPage } from "../../components/auth/VerifyEmailPage";
import { ProductShell } from "../../components/layout/ProductShell";

export const metadata: Metadata = {
  title: "Xác thực email | IELTS Water",
};

export default function Page() {
  return (
    <ProductShell>
      <Suspense fallback={null}>
        <VerifyEmailPage />
      </Suspense>
    </ProductShell>
  );
}
