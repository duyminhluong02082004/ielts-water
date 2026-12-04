import { notFound } from "next/navigation";
import { LocalDraftGate } from "../../../../components/content/LocalDraftGate";
import { ReadingExamPage } from "../../../../components/reading-exam/ReadingExamPage";
import { AdminPreviewBanner, ContentHiddenNotice } from "../../../../components/content/ContentHiddenNotice";
import { contentGate } from "../../../../lib/content/serverAccess";
import { getReadingLessonById } from "../../../../data/reading/reading-lessons";

type PageProps = {
  params:
    | {
        testId: string;
      }
    | Promise<{
        testId: string;
      }>;
};

export default async function Page({ params }: PageProps) {
  const { testId } = await params;

  const readingLessonBundle = getReadingLessonById(testId);

  if (!readingLessonBundle) {
    notFound();
  }

  // ADM-02: an admin can hide a lesson; learners get a friendly page, an admin previews it.
  const gate = await contentGate("READING", testId);
  if (gate.blocked) return <ContentHiddenNotice skill="READING" />;

  return (
    <>
      {gate.preview ? <AdminPreviewBanner /> : null}
      {gate.localDraft ? (
        <LocalDraftGate skill="READING" slug={testId} until={gate.localDraft.until} marker={gate.localDraft.marker} fallback={<ContentHiddenNotice skill="READING" />}>
          <ReadingExamPage
          lesson={readingLessonBundle.lesson}
          navigatorItems={readingLessonBundle.navigatorItems}
        />
        </LocalDraftGate>
      ) : (
        <ReadingExamPage
          lesson={readingLessonBundle.lesson}
          navigatorItems={readingLessonBundle.navigatorItems}
        />
      )}
    </>
  );
}