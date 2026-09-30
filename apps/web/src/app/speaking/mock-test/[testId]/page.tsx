import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SpeakingMockTestPage } from "../../../../components/speaking/SpeakingMockTestPage";
import { getSpeakingMockTest } from "../../../../lib/api/speakingClient";

type PageProps = { params: { testId: string } | Promise<{ testId: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { testId } = await params;
  const result = await getSpeakingMockTest(testId);
  return { title: result.ok ? `${result.data.title} · Thi thử Speaking | IELTS Water` : "Thi thử Speaking | IELTS Water" };
}

export default async function Page({ params }: PageProps) {
  const { testId } = await params;
  const result = await getSpeakingMockTest(testId);
  if (!result.ok) notFound();
  return <SpeakingMockTestPage test={result.data} />;
}
