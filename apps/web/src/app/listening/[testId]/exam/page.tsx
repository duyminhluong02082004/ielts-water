import { notFound } from "next/navigation";
import { ListeningExamPage } from "../../../../components/listening-exam/ListeningExamPage";
import { getListeningLessonById } from "../../../../data/listening/listening-lessons";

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

  const lesson = getListeningLessonById(testId);

  if (!lesson) {
    notFound();
  }

  return <ListeningExamPage lesson={lesson} />;
}
