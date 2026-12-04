import { notFound } from "next/navigation";
import { AdminPreviewBanner, ContentHiddenNotice } from "../../../../components/content/ContentHiddenNotice";
import { LocalDraftGate } from "../../../../components/content/LocalDraftGate";
import { ListeningExamPage } from "../../../../components/listening-exam/ListeningExamPage";
import { getListeningTest } from "../../../../lib/api/listeningContentClient";
import { contentGate } from "../../../../lib/content/serverAccess";

type PageProps = {
  params: { testId: string } | Promise<{ testId: string }>;
  searchParams: { section?: string } | Promise<{ section?: string }>;
};

export default async function Page({ params, searchParams }: PageProps) {
  const { testId } = await params;
  const { section } = await searchParams;

  // ADM-02: a hidden test is a friendly "tạm ẩn" page, not a 404 (an admin previews it).
  const gate = await contentGate("LISTENING", testId);
  if (gate.blocked) return <ContentHiddenNotice skill="LISTENING" />;

  const result = await getListeningTest(testId, { cookie: gate.cookie, draftStartedAt: gate.localDraft?.marker });
  if (!result.ok) notFound();

  const sectionNumber = section ? Number(section) : undefined;
  if (sectionNumber !== undefined && !result.test.sections.some((s) => s.sectionNumber === sectionNumber)) {
    notFound();
  }

  return (
    <>
      {gate.preview ? <AdminPreviewBanner /> : null}
      {gate.localDraft ? (
        <LocalDraftGate skill="LISTENING" slug={testId} until={gate.localDraft.until} marker={gate.localDraft.marker} fallback={<ContentHiddenNotice skill="LISTENING" />}>
          <ListeningExamPage test={result.test} sectionNumber={sectionNumber} />
        </LocalDraftGate>
      ) : (
        <ListeningExamPage test={result.test} sectionNumber={sectionNumber} />
      )}
    </>
  );
}
