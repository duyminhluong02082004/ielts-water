import { Suspense } from "react";
import type { Metadata } from "next";
import { IdentityTestPage } from "../../../../components/tutors/IdentityTestPage";

export const metadata: Metadata = {
  title: "Mô phỏng xác minh | IELTS Water",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense fallback={null}>
      <IdentityTestPage />
    </Suspense>
  );
}
