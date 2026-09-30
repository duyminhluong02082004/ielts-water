import { formatTimer } from "../../lib/reading-exam/timerUtils";

type Tone = "neutral" | "active" | "warning";

const TONE_CLASS: Record<Tone, string> = {
  neutral: "border-slate-200 bg-white text-slate-900",
  active: "border-rose-200 bg-rose-50 text-rose-700",
  warning: "border-amber-200 bg-amber-50 text-amber-800",
};

/**
 * One labelled clock. `limitSeconds` shows "0:42 / 2:00" (speaking time);
 * without it the value stands alone (a preparation countdown).
 */
export function SpeakingTimer({
  label,
  seconds,
  limitSeconds,
  tone = "neutral",
}: {
  label: string;
  seconds: number;
  limitSeconds?: number;
  tone?: Tone;
}) {
  return (
    <div className={`rounded-2xl border px-4 py-3 ${TONE_CLASS[tone]}`}>
      <p className="text-xs font-black uppercase tracking-[0.18em] opacity-70">{label}</p>
      <p className="mt-1 text-3xl font-black tabular-nums" aria-live="off">
        {formatTimer(Math.max(0, Math.floor(seconds)))}
        {limitSeconds !== undefined ? (
          <span className="text-lg font-bold opacity-60"> / {formatTimer(limitSeconds)}</span>
        ) : null}
      </p>
    </div>
  );
}
