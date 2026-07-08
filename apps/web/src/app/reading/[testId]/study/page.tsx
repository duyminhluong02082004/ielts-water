import { notFound } from "next/navigation";

import { ReadingStudyPage } from "../../../../components/reading-study/ReadingStudyPage";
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

  return (
    <ReadingStudyPage
      lesson={readingLessonConfig.lesson}
      searchParams={resolvedSearchParams}
    />
  );
}