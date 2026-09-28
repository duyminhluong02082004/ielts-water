type ListeningMultipleChoiceQuestionProps = {
  questionNumber: number;
  questionText: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

export function ListeningMultipleChoiceQuestion({
  questionNumber,
  questionText,
  options,
  value,
  onChange,
  disabled,
}: ListeningMultipleChoiceQuestionProps) {
  return (
    <fieldset className="rounded-2xl border border-slate-200 bg-white p-4">
      <legend className="px-1 text-sm font-semibold text-slate-900">
        Câu {questionNumber}. {questionText}
      </legend>

      <div className="mt-3 space-y-2">
        {options.map((option) => (
          <label
            key={option}
            className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 hover:border-cyan-400 has-[:checked]:border-cyan-600 has-[:checked]:bg-cyan-50"
          >
            <input
              type="radio"
              name={`listening-question-${questionNumber}`}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              disabled={disabled}
              className="h-4 w-4 accent-cyan-700"
            />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
