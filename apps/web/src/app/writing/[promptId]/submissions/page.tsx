import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WritingSubmissionsPage } from "../../../../components/writing/WritingSubmissionsPage";
import { ContentHiddenNotice } from "../../../../components/content/ContentHiddenNotice";
import { getContentAccess, serverCookie } from "../../../../lib/content/serverAccess";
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
  // ADM-02: the session is forwarded so a learner's own history of a hidden prompt keeps working.
  const cookie = await serverCookie();
  const prompt = await getWritingPromptById(promptId, { cookie });

  if (!prompt || prompt.status !== "PUBLISHED") {
    // A prompt an admin has hidden, which this visitor has no server history on, is "tạm ẩn", not a 404.
    const access = await getContentAccess("WRITING", promptId, cookie);
    if (access?.status === "HIDDEN" || access?.status === "ARCHIVED") return <ContentHiddenNotice skill="WRITING" />;
    notFound();
  }

  return <WritingSubmissionsPage prompt={prompt} />;
}
