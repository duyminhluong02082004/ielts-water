import type { SpeakingVocabulary } from "../../lib/api/speakingClient";
import { DIFFICULTY_LABELS } from "./speakingLabels";

export function SpeakingVocabularyList({ items }: { items: SpeakingVocabulary[] }) {
  if (items.length === 0) return null;

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5">
      <h3 className="text-sm font-black uppercase tracking-[0.18em] text-cyan-700">Từ vựng hữu ích</h3>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.word} className="rounded-2xl bg-slate-50 p-4">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-base font-black text-slate-950">{item.word}</span>
              <span className="text-sm text-slate-500">{item.ipa}</span>
              <span className="text-xs italic text-slate-500">{item.partOfSpeech}</span>
              <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-500">
                {DIFFICULTY_LABELS[item.difficulty] ?? item.difficulty}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-700">{item.meaning}</p>
            <p className="mt-1 text-sm italic text-slate-500">“{item.example}”</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function UsefulExpressions({ items }: { items: string[] }) {
  if (items.length === 0) return null;

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5">
      <h3 className="text-sm font-black uppercase tracking-[0.18em] text-cyan-700">Cụm diễn đạt hữu ích</h3>
      <ul className="mt-3 flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item} className="rounded-full bg-cyan-50 px-3 py-1.5 text-sm font-semibold text-cyan-900">
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}
