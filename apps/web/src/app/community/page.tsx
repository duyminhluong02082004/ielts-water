import { Suspense } from "react";
import type { Metadata } from "next";
import { CommunityFeedPage } from "../../components/community/CommunityFeedPage";

export const metadata: Metadata = {
  title: "Cộng đồng | IELTS Water",
  description: "Hỏi đáp, chia sẻ kinh nghiệm và nhật ký học IELTS cùng cộng đồng.",
};

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CommunityFeedPage />
    </Suspense>
  );
}
