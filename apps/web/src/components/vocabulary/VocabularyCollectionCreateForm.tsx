"use client";

type VocabularyCollectionCreateFormProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  /** Already-formatted, learner-facing copy (see
   * `formatVocabularyCollectionNameError` in vocabularyData.ts) — this
   * component never interprets error codes itself. */
  error: string | null;
  placeholder: string;
  submitLabel: string;
  /** A real accessible label, not just the placeholder — the placeholder
   * disappears once the learner starts typing, so it alone is not a
   * sufficient label for assistive technology. */
  inputAriaLabel: string;
};

/**
 * Vocabulary Folder Hierarchy Phase 4 — the one shared, purely
 * presentational create-Collection form, extracted from what was
 * previously inline-only JSX in `VocabularyLibraryNav.tsx`'s root-create
 * flow. Carries no domain/storage logic and no state of its own — the
 * caller owns `value`/`error` and decides what `onSubmit` actually calls
 * (`createVocabularyCollection(name)` for a root, `createVocabularyCollection
 * (name, activeCollection.id)` for a child) — this component has no idea
 * which. Root (`VocabularyLibraryNav`) and child
 * (`VocabularyCollectionHeader`) creation keep their own separate state
 * ownership and call patterns; only this rendering, and the underlying
 * `createVocabularyCollection`/`CreateVocabularyCollectionResult` contract
 * both already call, are shared.
 */
export function VocabularyCollectionCreateForm({
  value,
  onChange,
  onSubmit,
  onCancel,
  error,
  placeholder,
  submitLabel,
  inputAriaLabel,
}: VocabularyCollectionCreateFormProps) {
  return (
    <div>
      <input
        type="text"
        autoFocus
        aria-label={inputAriaLabel}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") onSubmit();
          if (event.key === "Escape") onCancel();
        }}
        placeholder={placeholder}
        className="w-full text-sm px-2 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-cyan-600"
      />
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
      <div className="flex justify-end gap-2 mt-1.5">
        <button
          type="button"
          onClick={onCancel}
          className="text-xs px-2 py-1 text-slate-600 hover:bg-slate-100 rounded"
        >
          Hủy
        </button>
        <button
          type="button"
          onClick={onSubmit}
          className="text-xs px-3 py-1 bg-cyan-700 text-white rounded font-medium hover:bg-cyan-800"
        >
          {submitLabel}
        </button>
      </div>
    </div>
  );
}
