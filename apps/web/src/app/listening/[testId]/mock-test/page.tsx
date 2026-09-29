import { notFound } from "next/navigation";
import { ListeningExamPage } from "../../../../components/listening-exam/ListeningExamPage";
import { getListeningTest } from "../../../../lib/api/listeningContentClient";

type PageProps = {
  params: { testId: string } | Promise<{ testId: string }>;
};

// A clean, memorable URL for the full 4-section, ~40-question timed run —
// same ListeningExamPage as .../exam, just always in full-test mode
// (no ?section). "Practice" and "Mock Test" are one content model, two
// presentation modes (LST-01 decision), not two separate pages' worth of
// logic.
export default async function Page({ params }: PageProps) {
  const { testId } = await params;

  const result = await getListeningTest(testId);
  if (!result.ok) notFound();

  return <ListeningExamPage test={result.test} />;
}
