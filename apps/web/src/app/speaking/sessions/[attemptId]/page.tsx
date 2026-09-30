import type { Metadata } from "next";
import { SpeakingSessionReviewPage } from "../../../../components/speaking/SpeakingSessionReviewPage";

type PageProps = { params: { attemptId: string } | Promise<{ attemptId: string }> };

export const metadata: Metadata = { title: "Xem lại phiên Speaking | IELTS Water" };

// The session belongs to the signed-in learner, so it is read in the browser
// with their cookie — the server-side page never sees it.
export default async function Page({ params }: PageProps) {
  const { attemptId } = await params;
  return <SpeakingSessionReviewPage attemptId={attemptId} />;
}
