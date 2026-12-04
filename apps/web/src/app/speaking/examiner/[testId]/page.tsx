import type { Metadata } from "next";
import { ContentHiddenNotice } from "../../../../components/content/ContentHiddenNotice";
import { ExaminerPage } from "../../../../components/speaking/examiner/ExaminerPage";
import { contentGate } from "../../../../lib/content/serverAccess";

type PageProps = { params: { testId: string } | Promise<{ testId: string }> };

export const metadata: Metadata = {
  title: "Phòng thi giám khảo AI · Speaking | IELTS Water",
};

export default async function Page({ params }: PageProps) {
  const { testId } = await params;
  // ADM-02: the examiner starts a live attempt of the mock test, so a hidden test is a friendly "tạm ẩn" page.
  const gate = await contentGate("SPEAKING", testId);
  if (gate.blocked) return <ContentHiddenNotice skill="SPEAKING" />;
  return <ExaminerPage slug={testId} />;
}
