"use client";

import { useState } from "react";
import {
  saveSelfReview,
  type SelfRating,
  type SelfReview,
  type SelfReviewDimension,
  type SelfReviewRatings,
} from "../../lib/api/speakingClient";
import { SELF_RATING_OPTIONS, SELF_REVIEW_DIMENSIONS, getSpeakingFailureMessage } from "./speakingLabels";

/**
 * The learner's own rating of the session. Deliberately a four-step scale,
 * never a band: it is saved as ratings, and nothing turns it into an IELTS
 * score.
 */
export function SelfReviewForm({ attemptId, initial }: { attemptId: string; initial: SelfReview | null }) {
  const [ratings, setRatings] = useState<Partial<SelfReviewRatings>>(initial?.ratings ?? {});
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">(initial ? "saved" : "idle");
  const [error, setError] = useState<string | null>(null);

  const complete = SELF_REVIEW_DIMENSIONS.every(({ key }) => ratings[key]);

  const setRating = (key: SelfReviewDimension, value: SelfRating) => {
    setRatings((current) => ({ ...current, [key]: value }));
    setState("idle");
  };

  const submit = async () => {
    if (!complete) return;
    setState("saving");
    setError(null);
    const result = await saveSelfReview({
      attemptId,
      ratings: ratings as SelfReviewRatings,
      notes: notes.trim() ? notes.trim() : null,
    });
    if (result.ok) {
      setState("saved");
    } else {
      setError(getSpeakingFailureMessage(result.failure));
      setState("error");
    }
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-black text-slate-950">Tự đánh giá</h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">
        Nghe lại bản ghi của bạn rồi tự nhận xét. Đây là ghi chú cho chính bạn — không phải điểm IELTS.
      </p>

      <div className="mt-5 space-y-4">
        {SELF_REVIEW_DIMENSIONS.map((dimension) => (
          <fieldset key={dimension.key}>
            <legend className="text-sm font-black text-slate-900">
              {dimension.label}
              <span className="ml-2 text-xs font-medium text-slate-500">{dimension.hint}</span>
            </legend>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SELF_RATING_OPTIONS.map((option) => {
                const checked = ratings[dimension.key] === option.value;
                return (
                  <label
                    key={option.value}
                    className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-3 py-2 text-sm font-bold transition ${
                      checked
                        ? "border-cyan-600 bg-cyan-50 text-cyan-900"
                        : "border-slate-200 text-slate-600 hover:border-slate-400"
                    }`}
                  >
                    <input
                      type="radio"
                      name={dimension.key}
                      value={option.value}
                      checked={checked}
                      onChange={() => setRating(dimension.key, option.value)}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>

      <label className="mt-5 block text-sm font-black text-slate-900">
        Ghi chú
        <textarea
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value);
            setState("idle");
          }}
          maxLength={2000}
          rows={3}
          placeholder="Ví dụ: ngập ngừng nhiều ở câu 2, cần thêm ví dụ cụ thể…"
          className="mt-2 w-full rounded-2xl border border-slate-300 p-3 text-sm font-normal text-slate-800 outline-none focus:border-cyan-600"
        />
      </label>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void submit()}
          disabled={!complete || state === "saving"}
          className="min-h-11 rounded-2xl bg-cyan-600 px-5 py-2.5 text-sm font-black text-white hover:bg-cyan-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {state === "saving" ? "Đang lưu…" : "Lưu tự đánh giá"}
        </button>
        {!complete ? <span className="text-xs text-slate-500">Chọn đủ 5 mục để lưu.</span> : null}
        {state === "saved" ? <span className="text-sm font-bold text-emerald-700">Đã lưu.</span> : null}
        {error ? <span role="alert" className="text-sm text-rose-700">{error}</span> : null}
      </div>
    </section>
  );
}
