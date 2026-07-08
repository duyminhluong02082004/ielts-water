import { notFound } from "next/navigation";
import { ReadingExamPage } from "../../../../components/reading-exam/ReadingExamPage";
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

  return (
    <ReadingExamPage
      lesson={readingLessonBundle.lesson}
      navigatorItems={readingLessonBundle.navigatorItems}
    />
  );
}