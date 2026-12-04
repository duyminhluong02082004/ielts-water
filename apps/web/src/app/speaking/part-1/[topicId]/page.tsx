import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SpeakingQuestionPage } from "../../../../components/speaking/SpeakingQuestionPage";
import { AdminPreviewBanner, ContentHiddenNotice } from "../../../../components/content/ContentHiddenNotice";
import { contentGate } from "../../../../lib/content/serverAccess";
import { getSpeakingTopic } from "../../../../lib/api/speakingClient";

type PageProps = { params: { topicId: string } | Promise<{ topicId: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { topicId } = await params;
  const result = await getSpeakingTopic(topicId);
  return { title: result.ok ? `${result.data.title} · Part 1 | Luyện nói | IELTS Water` : "Luyện nói | IELTS Water" };
}

export default async function Page({ params }: PageProps) {
  const { topicId } = await params;
  // ADM-02: a hidden topic is a friendly "tạm ẩn" page, not a 404 (an admin previews it).
  const gate = await contentGate("SPEAKING", topicId);
  if (gate.blocked) return <ContentHiddenNotice skill="SPEAKING" />;
  const result = await getSpeakingTopic(topicId, { cookie: gate.cookie });
  // The URL names the part, so a Part 2/3 slug under /part-1 is not a page.
  if (!result.ok || result.data.part !== 1) notFound();
  return (
    <>
      {gate.preview ? <AdminPreviewBanner /> : null}
      <SpeakingQuestionPage topic={result.data} />
    </>
  );
}
