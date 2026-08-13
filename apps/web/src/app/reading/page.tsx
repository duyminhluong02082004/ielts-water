import { Suspense } from "react";
import { ReadingListPage } from "../../components/reading/ReadingListPage";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ReadingListPage />
    </Suspense>
  );
}
