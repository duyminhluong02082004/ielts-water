type ReadingTestCardProps = {
  id: string;
  title: string;
  source: string;
  level: string;
  topic: string;
  questionTypePreview: string[];
  typeCount: number;
  moreTypeCount: number;
  passages: number;
  questions: number;
  estimatedTime: number;
  status: string;
  description: string;
};

export function ReadingTestCard({
  id,
  title,
  source,
  level,
  topic,
  questionTypePreview,
  typeCount,
  moreTypeCount,
  passages,
  questions,
  estimatedTime,
  status,
  description,
}: ReadingTestCardProps) {
  const isAvailable = status === "Available";

  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.2em] text-cyan-700">
            {source}
          </p>
          <h2 className="mt-2 text-2xl font-black text-slate-950">{title}</h2>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-black ${
            isAvailable
              ? "bg-emerald-100 text-emerald-700"
              : "bg-slate-100 text-slate-500"
          }`}
        >
          {status}
        </span>
      </div>

      <p className="mt-4 text-sm leading-6 text-slate-600">{description}</p>

      <div className="mt-5 flex flex-wrap gap-2">
        <span className="rounded-full bg-cyan-50 px-3 py-1 text-xs font-bold text-cyan-700">
          {level}
        </span>
        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
          {topic}
        </span>
        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
          {estimatedTime} min
        </span>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-slate-50 p-3 text-center">
          <p className="text-xl font-black text-slate-950">{passages}</p>
          <p className="text-xs font-bold text-slate-500">Passage</p>
        </div>

        <div className="rounded-2xl bg-slate-50 p-3 text-center">
          <p className="text-xl font-black text-slate-950">{questions}</p>
          <p className="text-xs font-bold text-slate-500">Questions</p>
        </div>

        <div className="rounded-2xl bg-slate-50 p-3 text-center">
          <p className="text-xl font-black text-slate-950">{typeCount}</p>
          <p className="text-xs font-bold text-slate-500">Types</p>
        </div>
      </div>

      <div className="mt-5">
        <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">
          Question types
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {questionTypePreview.map((type) => (
            <span
              key={type}
              className="rounded-full border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600"
            >
              {type}
            </span>
          ))}
          {moreTypeCount > 0 && (
            <span className="rounded-full border border-dashed border-slate-300 px-3 py-1 text-xs font-bold text-slate-400">
              +{moreTypeCount} more
            </span>
          )}
        </div>
      </div>

      <div className="mt-6">
  <a
    href={isAvailable ? `/reading/${id}/start` : "#"}
    className={`inline-flex rounded-2xl px-5 py-3 text-sm font-black ${
      isAvailable
        ? "bg-cyan-600 text-white hover:bg-cyan-700"
        : "cursor-not-allowed bg-slate-100 text-slate-400"
    }`}
  >
    Start Lesson →
  </a>

  {isAvailable && (
    <p className="mt-3 text-xs font-bold leading-5 text-slate-500">
      Choose Study, Practice, or Timed Simulation on the next screen.
    </p>
  )}
</div>
    </article>
  );
}