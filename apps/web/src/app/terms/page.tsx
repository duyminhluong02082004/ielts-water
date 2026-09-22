import type { Metadata } from "next";
import { LegalPage } from "../../components/legal/LegalPage";
import { ProductShell } from "../../components/layout/ProductShell";
import { TERMS_SECTIONS } from "../../data/legal/legalContent";

export const metadata: Metadata = {
  title: "Điều khoản sử dụng | IELTS Water",
  description: "Sản phẩm này là gì, nó không làm gì, và bạn chịu trách nhiệm gì.",
};

export default function Page() {
  return (
    <ProductShell>
      <LegalPage
        title="Điều khoản sử dụng"
        intro="Sản phẩm này là gì, nó không làm gì, và bạn chịu trách nhiệm gì."
        sections={TERMS_SECTIONS}
        otherHref="/privacy"
        otherLabel="Chính sách quyền riêng tư →"
      />
    </ProductShell>
  );
}
