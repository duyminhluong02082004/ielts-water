import { questionTypes, readingLevels, readingTopics } from "./reading.constants";

export function ReadingFilterBar() {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <input
          className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none transition focus:border-cyan-500 focus:bg-white"
          placeholder="Search reading tests..."
        />

        <select className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none">
          {readingLevels.map((level) => (
            <option key={level}>{level}</option>
          ))}
        </select>

        <select className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none">
          {readingTopics.map((topic) => (
            <option key={topic}>{topic}</option>
          ))}
        </select>

        <select className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none">
          {[...new Set(questionTypes)].map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      </div>
    </section>
  );
}