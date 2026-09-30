import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SpeakingCueCardPage } from "../../../../components/speaking/SpeakingCueCardPage";
import { getSpeakingTopic } from "../../../../lib/api/speakingClient";

type PageProps = { params: { topicId: string } | Promise<{ topicId: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { topicId } = await params;
  const result = await getSpeakingTopic(topicId);
  return { title: result.ok ? `${result.data.title} · Part 2 | Luyện nói | IELTS Water` : "Luyện nói | IELTS Water" };
}

export default async function Page({ params }: PageProps) {
  const { topicId } = await params;
  const result = await getSpeakingTopic(topicId);
  if (!result.ok || result.data.part !== 2) notFound();
  return <SpeakingCueCardPage topic={result.data} />;
}
