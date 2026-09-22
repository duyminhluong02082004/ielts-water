import type { Metadata } from "next";
import { LegalPage } from "../../components/legal/LegalPage";
import { ProductShell } from "../../components/layout/ProductShell";
import { PRIVACY_SECTIONS } from "../../data/legal/legalContent";

export const metadata: Metadata = {
  title: "Quyền riêng tư | IELTS Water",
  description: "Chúng tôi lưu những gì về bạn, vì sao, và bạn kiểm soát được những gì.",
};

export default function Page() {
  return (
    <ProductShell>
      <LegalPage
        title="Chính sách quyền riêng tư"
        intro="Chúng tôi lưu những gì về bạn, vì sao, và bạn kiểm soát được những gì."
        sections={PRIVACY_SECTIONS}
        otherHref="/terms"
        otherLabel="Điều khoản sử dụng →"
      />
    </ProductShell>
  );
}
