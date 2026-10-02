import type { Metadata } from "next";
import { ExaminerPage } from "../../../../components/speaking/examiner/ExaminerPage";

type PageProps = { params: { testId: string } | Promise<{ testId: string }> };

export const metadata: Metadata = {
  title: "Phòng thi giám khảo AI · Speaking | IELTS Water",
};

export default async function Page({ params }: PageProps) {
  const { testId } = await params;
  return <ExaminerPage slug={testId} />;
}
