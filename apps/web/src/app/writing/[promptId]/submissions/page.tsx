import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WritingSubmissionsPage } from "../../../../components/writing/WritingSubmissionsPage";
import { getWritingPromptById } from "../../../../data/writing/writing-prompts";

type PageProps = {
  params: { promptId: string } | Promise<{ promptId: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { promptId } = await params;
  const prompt = await getWritingPromptById(promptId);
  return {
    title: prompt
      ? `Các lần đã nộp — ${prompt.title} | Luyện viết | IELTS Water`
      : "Luyện viết | IELTS Water",
  };
}

export default async function Page({ params }: PageProps) {
  const { promptId } = await params;
  const prompt = await getWritingPromptById(promptId);

  if (!prompt || prompt.status !== "PUBLISHED") {
    notFound();
  }

  return <WritingSubmissionsPage prompt={prompt} />;
}
