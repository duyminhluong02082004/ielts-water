import { notFound } from "next/navigation";
import { AppFooter } from "../../../../components/layout/AppFooter";
import { AppHeader } from "../../../../components/layout/AppHeader";
import { ReadingLessonStartClient } from "../../../../components/reading/ReadingLessonStartClient";
import { getReadingLessonById } from "../../../../data/reading/reading-lessons";
import { getLessonSetupSummary } from "../../../../lib/reading/lessonSetupUtils";

type PageProps = {
  params: { testId: string } | Promise<{ testId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { testId } = await params;
  const readingLessonBundle = getReadingLessonById(testId);

  if (!readingLessonBundle) notFound();

  const lesson = readingLessonBundle.lesson;
  const setupSummary = getLessonSetupSummary(lesson);

  return (
    <main className="min-h-screen bg-slate-50">
      <AppHeader />

      <ReadingLessonStartClient
        testId={testId}
        lesson={lesson}
        setupSummary={setupSummary}
      />

      <AppFooter />
    </main>
  );
}