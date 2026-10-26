import type { Metadata } from "next";
import { CommunityProfilePage } from "../../../../components/community/CommunityProfilePage";

export const metadata: Metadata = {
  title: "Hồ sơ | Cộng đồng IELTS Water",
};

export default async function Page({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  return <CommunityProfilePage userId={userId} />;
}
