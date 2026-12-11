import { notFound } from "next/navigation";
import { AppFooter } from "../../../../components/layout/AppFooter";
import { AppHeader } from "../../../../components/layout/AppHeader";
import { ReadingLessonStartClient } from "../../../../components/reading/ReadingLessonStartClient";
import { LocalDraftGate } from "../../../../components/content/LocalDraftGate";
import { AdminPreviewBanner, ContentHiddenNotice } from "../../../../components/content/ContentHiddenNotice";
import { contentGate } from "../../../../lib/content/serverAccess";
import { getReadingLessonById } from "../../../../data/reading/reading-lessons";
import { getLessonSetupSummary } from "../../../../lib/reading/lessonSetupUtils";
import { getInitialScopeIds } from "../../../../lib/reading/startScope";

type PageProps = {
  params: { testId: string } | Promise<{ testId: string }>;
  // PLAN-02: "?scope=type:X" (or "?type=X") opens the lesson with that scope already chosen.
  searchParams?: { scope?: string | string[]; type?: string | string[] } | Promise<{ scope?: string | string[]; type?: string | string[] }>;
};

const firstOf = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function Page({ params, searchParams }: PageProps) {
  const { testId } = await params;
  const query = (await searchParams) ?? {};
  const readingLessonBundle = getReadingLessonById(testId);

  if (!readingLessonBundle) notFound();

  // ADM-02: an admin can hide a lesson; learners get a friendly page, an admin previews it.
  const gate = await contentGate("READING", testId);
  if (gate.blocked) return <ContentHiddenNotice skill="READING" />;

  const lesson = readingLessonBundle.lesson;
  const setupSummary = getLessonSetupSummary(lesson);
  const initialScope = getInitialScopeIds(setupSummary.passageSections, { scope: firstOf(query.scope), type: firstOf(query.type) });

  const startPage = (
    <main className="min-h-screen bg-slate-50">
      {gate.preview ? <AdminPreviewBanner /> : null}
      <AppHeader />

      <ReadingLessonStartClient
        key={JSON.stringify(initialScope)}
        testId={testId}
        lesson={lesson}
        setupSummary={setupSummary}
        initialScope={initialScope}
      />

      <AppFooter />
    </main>
  );

  // Hidden after the learner began a draft on this device: they may still carry on within 24 h (see LocalDraftGate).
  if (gate.localDraft) {
    return (
      <LocalDraftGate skill="READING" slug={testId} until={gate.localDraft.until} marker={gate.localDraft.marker} fallback={<ContentHiddenNotice skill="READING" />}>
        {startPage}
      </LocalDraftGate>
    );
  }
  return startPage;
}