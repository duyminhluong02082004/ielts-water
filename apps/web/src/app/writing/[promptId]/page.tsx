import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WritingWorkspacePage } from "../../../components/writing/WritingWorkspacePage";
import { getWritingPromptById } from "../../../data/writing/writing-prompts";

type PageProps = {
  params: { promptId: string } | Promise<{ promptId: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { promptId } = await params;
  const prompt = await getWritingPromptById(promptId);
  return {
    title: prompt ? `${prompt.title} | Luyện viết | IELTS Water` : "Luyện viết | IELTS Water",
  };
}

export default async function Page({ params }: PageProps) {
  const { promptId } = await params;
  const prompt = await getWritingPromptById(promptId);

  // Only PUBLISHED prompts are reachable, and only by id — the registry is
  // the single source, same as getReadingLessonById for /reading/[testId].
  if (!prompt || prompt.status !== "PUBLISHED") {
    notFound();
  }

  return <WritingWorkspacePage prompt={prompt} />;
}
