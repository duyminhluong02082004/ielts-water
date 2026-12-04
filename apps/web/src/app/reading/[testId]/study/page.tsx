import { notFound } from "next/navigation";

import { ReadingStudyPage } from "../../../../components/reading-study/ReadingStudyPage";
import { AdminPreviewBanner, ContentHiddenNotice } from "../../../../components/content/ContentHiddenNotice";
import { contentGate } from "../../../../lib/content/serverAccess";
import { getReadingLessonById } from "../../../../data/reading/reading-lessons";

type ReadingStudyRouteProps = {
  params: Promise<{
    testId: string;
  }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ReadingStudyRoute({
  params,
  searchParams,
}: ReadingStudyRouteProps) {
  const { testId } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : {};

  const readingLessonConfig = getReadingLessonById(testId);

  if (!readingLessonConfig) {
    notFound();
  }

  // ADM-02: an admin can hide a lesson; learners get a friendly page, an admin previews it. A learner who already
  // finished the lesson may still study it (read-only); starting it again stays blocked.
  const gate = await contentGate("READING", testId, { study: true });
  if (gate.blocked) return <ContentHiddenNotice skill="READING" />;

  return (
    <>
      {gate.preview ? <AdminPreviewBanner /> : null}
      <ReadingStudyPage
        lesson={readingLessonConfig.lesson}
        searchParams={resolvedSearchParams}
      />
    </>
  );
}