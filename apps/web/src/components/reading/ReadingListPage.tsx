import Link from "next/link";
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
          <Link
            href="/"
            className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-black text-slate-700 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50"
          >
            ← Trang chủ
          </Link>

          <p className="text-sm font-black uppercase tracking-[0.22em] text-cyan-700">
            IELTS Water Reading
          </p>

          <h1 className="mt-3 text-4xl font-black tracking-tight text-slate-950 md:text-6xl">
            Chọn bài học IELTS Reading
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