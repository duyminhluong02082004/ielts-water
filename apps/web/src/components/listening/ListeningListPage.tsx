import Link from "next/link";
import { ProductShell } from "../layout/ProductShell";
import { getAllListeningLessons } from "../../data/listening/listening-lessons";

export function ListeningListPage() {
  const lessons = getAllListeningLessons();

  return (
    <ProductShell>
      <div className="min-h-screen bg-slate-50 text-slate-950">
        <section className="mx-auto max-w-5xl px-5 py-10">
          <p className="text-sm font-black uppercase tracking-[0.22em] text-cyan-700">
            IELTS Water Listening
          </p>

          <h1 className="mt-3 text-4xl font-black tracking-tight text-slate-950 md:text-5xl">
            Chọn bài Listening của bạn.
          </h1>

          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">
            Đang trong giai đoạn thử nghiệm ban đầu — audio được đọc trực
            tiếp bằng trình duyệt, chưa phải giọng thu âm thật.
          </p>

          <div className="mt-8 grid gap-5">
            {lessons.map((lesson) => (
              <article
                key={lesson.testId}
                className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
              >
                <p className="text-xs font-black uppercase tracking-[0.2em] text-cyan-700">
                  {lesson.source ?? "Listening"}
                </p>
                <h2 className="mt-2 text-2xl font-black text-slate-950">{lesson.title}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">{lesson.subtitle}</p>

                <div className="mt-4 flex flex-wrap gap-2">
                  {lesson.difficulty ? (
                    <span className="rounded-full bg-cyan-50 px-3 py-1 text-xs font-bold text-cyan-700">
                      {lesson.difficulty}
                    </span>
                  ) : null}
                  {lesson.topic ? (
                    <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                      {lesson.topic}
                    </span>
                  ) : null}
                  <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                    {lesson.estimatedTimeMinutes} phút
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                    {lesson.questions.length} câu hỏi
                  </span>
                </div>

                <Link
                  href={`/listening/${lesson.testId}/exam`}
                  className="mt-5 inline-flex rounded-2xl bg-cyan-600 px-5 py-3 text-sm font-black text-white hover:bg-cyan-700"
                >
                  Bắt đầu bài học →
                </Link>
              </article>
            ))}
          </div>
        </section>
      </div>
    </ProductShell>
  );
}
