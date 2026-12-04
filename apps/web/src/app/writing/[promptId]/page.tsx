import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPreviewBanner, ContentHiddenNotice } from "../../../components/content/ContentHiddenNotice";
import { LocalDraftGate } from "../../../components/content/LocalDraftGate";
import { WritingWorkspacePage } from "../../../components/writing/WritingWorkspacePage";
import { getWritingPromptById } from "../../../data/writing/writing-prompts";
import { contentGate } from "../../../lib/content/serverAccess";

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

  // ADM-02: a hidden prompt is a friendly "tạm ẩn" page, not a 404 (an admin previews it).
  const gate = await contentGate("WRITING", promptId);
  if (gate.blocked) return <ContentHiddenNotice skill="WRITING" />;

  const prompt = await getWritingPromptById(promptId, { cookie: gate.cookie, draftStartedAt: gate.localDraft?.marker });

  // Only PUBLISHED prompts are reachable, and only by id — the registry is
  // the single source, same as getReadingLessonById for /reading/[testId].
  if (!prompt || prompt.status !== "PUBLISHED") {
    notFound();
  }

  return (
    <>
      {gate.preview ? <AdminPreviewBanner /> : null}
      {gate.localDraft ? (
        <LocalDraftGate skill="WRITING" slug={promptId} until={gate.localDraft.until} marker={gate.localDraft.marker} fallback={<ContentHiddenNotice skill="WRITING" />}>
          <WritingWorkspacePage prompt={prompt} />
        </LocalDraftGate>
      ) : (
        <WritingWorkspacePage prompt={prompt} />
      )}
    </>
  );
}
