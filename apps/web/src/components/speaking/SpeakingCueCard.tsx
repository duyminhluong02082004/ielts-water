import type { SpeakingQuestion } from "../../lib/api/speakingClient";

/** The Part 2 topic card, laid out the way a candidate sees it in the exam. */
export function SpeakingCueCard({ question }: { question: SpeakingQuestion }) {
  return (
    <article className="rounded-3xl border-2 border-slate-900 bg-white p-6 shadow-sm">
      <p className="text-xs font-black uppercase tracking-[0.18em] text-cyan-700">Part 2 · Cue Card</p>
      <h2 className="mt-3 text-2xl font-black leading-snug text-slate-950">{question.questionText}</h2>
      <p className="mt-4 text-sm font-bold text-slate-700">You should say:</p>
      <ul className="mt-2 space-y-1.5">
        {question.cueCardPoints.map((point) => (
          <li key={point} className="flex gap-2 text-base text-slate-800">
            <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-600" />
            {point}
          </li>
        ))}
      </ul>
      {question.cueCardClosing ? (
        <p className="mt-4 text-base font-semibold text-slate-900">{question.cueCardClosing}</p>
      ) : null}
    </article>
  );
}
