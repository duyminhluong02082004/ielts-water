type ListeningShortAnswerQuestionProps = {
  questionNumber: number;
  questionText: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

export function ListeningShortAnswerQuestion({
  questionNumber,
  questionText,
  value,
  onChange,
  disabled,
}: ListeningShortAnswerQuestionProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <label
        htmlFor={`listening-question-${questionNumber}`}
        className="text-sm font-semibold text-slate-900"
      >
        Câu {questionNumber}. {questionText}
      </label>

      <input
        id={`listening-question-${questionNumber}`}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        placeholder="Nhập câu trả lời"
        className="mt-2 w-full max-w-xs rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100 disabled:bg-slate-50 disabled:text-slate-500"
      />
    </div>
  );
}
