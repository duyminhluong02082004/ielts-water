import { AppFooter } from "../layout/AppFooter";
import { AppHeader } from "../layout/AppHeader";
import { ReadingFilterBar } from "./ReadingFilterBar";
import { ReadingTestCard } from "./ReadingTestCard";
import { readingTests } from "./reading.constants";
import { ReadingDraftPanel } from "./ReadingDraftPanel";

export function ReadingListPage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <AppHeader />

      <section className="mx-auto max-w-7xl px-5 py-10">
        <div className="mb-8">
          <p className="text-sm font-black uppercase tracking-[0.22em] text-cyan-700">
            IELTS Water Reading
          </p>

          <h1 className="mt-3 text-4xl font-black tracking-tight text-slate-950 md:text-6xl">
            Choose your Reading lesson.
          </h1>

          <p className="mt-4 max-w-3xl text-lg leading-8 text-slate-600">
            Làm bài như thi thật ở Exam Mode, hoặc học sâu hơn bằng Study Mode
            với explanation, evidence, vocabulary cards và paragraph summaries.
          </p>
        </div>

        <ReadingDraftPanel />

        <ReadingFilterBar />

        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          {readingTests.map((test) => (
            <ReadingTestCard key={test.id} {...test} />
          ))}
        </div>
      </section>

      <AppFooter />
    </main>
  );
}