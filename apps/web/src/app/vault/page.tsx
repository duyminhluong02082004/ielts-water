import { VocabularyVaultClient } from "../../components/vault/VocabularyVaultClient";

export const metadata = {
  title: "Kho Từ Vựng (Vocabulary Vault) — IELTS Water",
  description: "Quản lý, lật thẻ flashcard và ôn tập lại từ vựng đã lưu từ các bài đọc IELTS.",
};

export default function VaultPage() {
  return <VocabularyVaultClient />;
}
