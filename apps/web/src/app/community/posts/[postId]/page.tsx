import type { Metadata } from "next";
import { PostDetailPage } from "../../../../components/community/PostDetailPage";

export const metadata: Metadata = {
  title: "Bài viết | Cộng đồng IELTS Water",
};

export default async function Page({ params }: { params: Promise<{ postId: string }> }) {
  const { postId } = await params;
  return <PostDetailPage postId={postId} />;
}
