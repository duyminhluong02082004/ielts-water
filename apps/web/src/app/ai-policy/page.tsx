import type { Metadata } from "next";
import { LegalPage } from "../../components/legal/LegalPage";
import { ProductShell } from "../../components/layout/ProductShell";
import { AI_POLICY_SECTIONS } from "../../data/legal/legalContent";

export const metadata: Metadata = {
  title: "Chính sách sử dụng AI | IELTS Water",
  description: "AI làm gì trong IELTS Water, giới hạn của nó, và dữ liệu nào được gửi tới dịch vụ AI.",
};

export default function Page() {
  return (
    <ProductShell>
      <LegalPage
        title="Chính sách sử dụng AI"
        intro="AI làm gì trong IELTS Water, giới hạn của nó, và dữ liệu nào được gửi tới dịch vụ AI."
        sections={AI_POLICY_SECTIONS}
        current="ai"
      />
    </ProductShell>
  );
}
