"use client";

/**
 * ACC-09 — the 6-digit emailed code. One field (not six boxes): it pastes,
 * autofills from the email on phones (`one-time-code`) and is readable by a
 * screen reader as a single value.
 */
export function CodeInput({ value, onChange, id = "code" }: { value: string; onChange: (value: string) => void; id?: string }) {
  return (
    <input
      id={id}
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]*"
      maxLength={7}
      required
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/[^\d]/g, "").slice(0, 6))}
      placeholder="••••••"
      aria-label="Mã gồm 6 chữ số"
      className="w-full rounded-lg border border-slate-300 px-3 py-3 text-center font-mono text-2xl font-bold tracking-[0.5em] text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
    />
  );
}

/** Seconds left before another code can be requested (the server's own cooldown is 60s). */
export const RESEND_COOLDOWN_SECONDS = 60;
