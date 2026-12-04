import { notFound } from "next/navigation";
import { AdminPreviewBanner, ContentHiddenNotice } from "../../../../components/content/ContentHiddenNotice";
import { LocalDraftGate } from "../../../../components/content/LocalDraftGate";
import { ListeningExamPage } from "../../../../components/listening-exam/ListeningExamPage";
import { getListeningTest } from "../../../../lib/api/listeningContentClient";
import { contentGate } from "../../../../lib/content/serverAccess";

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

  // ADM-02: see ../exam/page.tsx.
  const gate = await contentGate("LISTENING", testId);
  if (gate.blocked) return <ContentHiddenNotice skill="LISTENING" />;

  const result = await getListeningTest(testId, { cookie: gate.cookie, draftStartedAt: gate.localDraft?.marker });
  if (!result.ok) notFound();

  return (
    <>
      {gate.preview ? <AdminPreviewBanner /> : null}
      {gate.localDraft ? (
        <LocalDraftGate skill="LISTENING" slug={testId} until={gate.localDraft.until} marker={gate.localDraft.marker} fallback={<ContentHiddenNotice skill="LISTENING" />}>
          <ListeningExamPage test={result.test} />
        </LocalDraftGate>
      ) : (
        <ListeningExamPage test={result.test} />
      )}
    </>
  );
}
