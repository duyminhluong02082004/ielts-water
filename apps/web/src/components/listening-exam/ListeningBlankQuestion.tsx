type ListeningBlankQuestionProps = {
  questionNumber: number;
  prompt: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

/**
 * Shared renderer for every "type one short answer" question —
 * FORM_COMPLETION, NOTE_COMPLETION, SENTENCE_COMPLETION, SUMMARY_COMPLETION
 * and TABLE_COMPLETION all normalize to this same shape in
 * lib/listening-study/listeningContentAdapter.ts, differing only in how
 * `prompt` reads ("Surname:" vs. a template sentence with a blank vs. a
 * table row/column label) — the interaction is identical.
 */
export function ListeningBlankQuestion({
  questionNumber,
  prompt,
  value,
  onChange,
  disabled,
}: ListeningBlankQuestionProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
      <label
        htmlFor={`listening-question-${questionNumber}`}
        className="text-base font-bold text-slate-900 md:text-lg"
      >
        Câu {questionNumber}. {prompt}
      </label>

      <input
        id={`listening-question-${questionNumber}`}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        placeholder="Nhập câu trả lời"
        className="mt-3 w-full max-w-sm rounded-xl border border-slate-300 px-4 py-3 text-base text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100 disabled:bg-slate-50 disabled:text-slate-500 md:text-lg"
      />
    </div>
  );
}
