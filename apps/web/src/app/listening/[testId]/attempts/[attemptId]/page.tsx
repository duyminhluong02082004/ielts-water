"use client";

import { useParams } from "next/navigation";
import { ListeningAttemptReviewPage } from "../../../../../components/listening-exam/ListeningAttemptReviewPage";

export default function Page() {
  const params = useParams<{ testId: string; attemptId: string }>();
  return <ListeningAttemptReviewPage testId={params.testId} attemptId={params.attemptId} />;
}
