import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SpeakingMockTestPage } from "../../../../components/speaking/SpeakingMockTestPage";
import { AdminPreviewBanner, ContentHiddenNotice } from "../../../../components/content/ContentHiddenNotice";
import { contentGate } from "../../../../lib/content/serverAccess";
import { getSpeakingMockTest } from "../../../../lib/api/speakingClient";

type PageProps = { params: { testId: string } | Promise<{ testId: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { testId } = await params;
  const result = await getSpeakingMockTest(testId);
  return { title: result.ok ? `${result.data.title} · Thi thử Speaking | IELTS Water` : "Thi thử Speaking | IELTS Water" };
}

export default async function Page({ params }: PageProps) {
  const { testId } = await params;
  // ADM-02: a hidden mock test is a friendly "tạm ẩn" page, not a 404 (an admin previews it).
  const gate = await contentGate("SPEAKING", testId);
  if (gate.blocked) return <ContentHiddenNotice skill="SPEAKING" />;
  const result = await getSpeakingMockTest(testId, { cookie: gate.cookie });
  if (!result.ok) notFound();
  return (
    <>
      {gate.preview ? <AdminPreviewBanner /> : null}
      <SpeakingMockTestPage test={result.data} />
    </>
  );
}
