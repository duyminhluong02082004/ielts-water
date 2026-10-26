import type { Metadata } from "next";
import { MatchReviewPage } from "../../../../components/arena/MatchReviewPage";

export const metadata: Metadata = {
  title: "Xem lại trận | IELTS Arena",
};

export default async function Page({ params }: { params: Promise<{ matchId: string }> }) {
  const { matchId } = await params;
  return <MatchReviewPage matchId={matchId} />;
}
