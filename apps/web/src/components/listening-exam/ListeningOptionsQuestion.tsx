import type { ListeningOptionItem } from "../../types/listening.types";

type ListeningOptionsQuestionProps = {
  questionNumber: number;
  questionText: string;
  options: ListeningOptionItem[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

/**
 * Shared renderer for every "pick one of a few labelled options" question —
 * MULTIPLE_CHOICE, MATCHING, MAP_LABELLING all normalize to this same shape
 * in lib/listening-study/listeningContentAdapter.ts. `value`/`onChange`
 * carry the selected option's `key`, not its label.
 */
export function ListeningOptionsQuestion({
  questionNumber,
  questionText,
  options,
  value,
  onChange,
  disabled,
}: ListeningOptionsQuestionProps) {
  return (
    <fieldset className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
      <legend className="px-1 text-base font-bold text-slate-900 md:text-lg">
        Câu {questionNumber}. {questionText}
      </legend>

      <div className="mt-3 space-y-2.5">
        {options.map((option) => (
          <label
            key={option.key}
            className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-base text-slate-800 hover:border-cyan-400 has-[:checked]:border-cyan-600 has-[:checked]:bg-cyan-50 md:text-lg"
          >
            <input
              type="radio"
              name={`listening-question-${questionNumber}`}
              value={option.key}
              checked={value === option.key}
              onChange={() => onChange(option.key)}
              disabled={disabled}
              className="h-5 w-5 accent-cyan-700"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
