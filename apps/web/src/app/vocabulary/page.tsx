import { Suspense } from "react";
import type { Metadata } from "next";
import { VocabularyPage } from "../../components/vocabulary/VocabularyPage";

export const metadata: Metadata = {
  title: "Từ vựng | IELTS Water",
  description: "Lưu và ôn lại từ vựng từ mọi bài học ở một nơi duy nhất.",
};

export default function Page() {
  return (
    <Suspense fallback={null}>
      <VocabularyPage />
    </Suspense>
  );
}
