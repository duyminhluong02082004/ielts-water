import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WritingReviewPage } from "../../../../../components/writing/WritingReviewPage";
import { ContentHiddenNotice } from "../../../../../components/content/ContentHiddenNotice";
import { getContentAccess, serverCookie } from "../../../../../lib/content/serverAccess";
import { getWritingPromptById } from "../../../../../data/writing/writing-prompts";

type PageProps = {
  params:
    | { promptId: string; submissionId: string }
    | Promise<{ promptId: string; submissionId: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { promptId } = await params;
  const prompt = await getWritingPromptById(promptId);
  return {
    title: prompt
      ? `Xem lại — ${prompt.title} | Luyện viết | IELTS Water`
      : "Luyện viết | IELTS Water",
  };
}

// The prompt is resolved on the server from the registry; the submission is
// read on the client, because it lives in this browser's localStorage and the
// server has no way to know whether it exists. A submission id that resolves
// to nothing gets an honest "not on this device" page from WritingReviewPage
// rather than a 404 — the prompt is real, the route is right, and only the
// learner's local data is missing.
export default async function Page({ params }: PageProps) {
  const { promptId, submissionId } = await params;
  // ADM-02: the session is forwarded so a learner's own history of a hidden prompt keeps working.
  const cookie = await serverCookie();
  const prompt = await getWritingPromptById(promptId, { cookie });

  if (!prompt || prompt.status !== "PUBLISHED") {
    // A prompt an admin has hidden, which this visitor has no server history on, is "tạm ẩn", not a 404.
    const access = await getContentAccess("WRITING", promptId, cookie);
    if (access?.status === "HIDDEN" || access?.status === "ARCHIVED") return <ContentHiddenNotice skill="WRITING" />;
    notFound();
  }

  return <WritingReviewPage prompt={prompt} submissionId={submissionId} />;
}
