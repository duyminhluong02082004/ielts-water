import { Suspense } from "react";
import type { Metadata } from "next";
import { PaymentTestPage } from "../../../components/tutors/PaymentTestPage";

export const metadata: Metadata = {
  title: "Thanh toán mô phỏng | IELTS Water",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense fallback={null}>
      <PaymentTestPage />
    </Suspense>
  );
}
