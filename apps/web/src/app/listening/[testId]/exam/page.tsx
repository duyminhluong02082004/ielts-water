import { notFound } from "next/navigation";
import { ListeningExamPage } from "../../../../components/listening-exam/ListeningExamPage";
import { getListeningTest } from "../../../../lib/api/listeningContentClient";

type PageProps = {
  params: { testId: string } | Promise<{ testId: string }>;
  searchParams: { section?: string } | Promise<{ section?: string }>;
};

export default async function Page({ params, searchParams }: PageProps) {
  const { testId } = await params;
  const { section } = await searchParams;

  const result = await getListeningTest(testId);
  if (!result.ok) notFound();

  const sectionNumber = section ? Number(section) : undefined;
  if (sectionNumber !== undefined && !result.test.sections.some((s) => s.sectionNumber === sectionNumber)) {
    notFound();
  }

  return <ListeningExamPage test={result.test} sectionNumber={sectionNumber} />;
}
