// A pure function, not a backend service — mirrors
// lib/reading-exam/scoring.ts's getReadingBandEstimate exactly. The server
// already trusts a client-computed score/maxScore/bandEstimate at submit
// (attempts.schema.ts), so isolating this into its own module is what makes
// it "not hardcoded in the UI, easy to change later" — there is no other
// client/server split in this app to invent one for.
//
// Unlike Reading's linear (correct/total)*9 formula, this is a lookup table:
// easier to revise one threshold later than a formula, and closer to real
// IELTS Listening's genuinely non-linear conversion shape. The numbers below
// are a commonly-cited APPROXIMATE conversion used across many IELTS
// preparation resources, not the official Cambridge table (which is not
// published) — good enough for an estimate, not a claim of exactness.
//
// Gated on total === 40, not a range like Reading's [36, 42]: every
// ListeningTest is now a fixed 40-question test, so there is no partial
// length to allow for.

const LISTENING_BAND_THRESHOLDS: { minCorrect: number; band: number }[] = [
  { minCorrect: 39, band: 9 },
  { minCorrect: 37, band: 8.5 },
  { minCorrect: 35, band: 8 },
  { minCorrect: 32, band: 7.5 },
  { minCorrect: 30, band: 7 },
  { minCorrect: 26, band: 6.5 },
  { minCorrect: 23, band: 6 },
  { minCorrect: 18, band: 5.5 },
  { minCorrect: 16, band: 5 },
  { minCorrect: 13, band: 4.5 },
  { minCorrect: 10, band: 4 },
  { minCorrect: 7, band: 3.5 },
  { minCorrect: 5, band: 3 },
  { minCorrect: 3, band: 2.5 },
  { minCorrect: 0, band: 2 },
];

export function isFullListeningBandEligible(total: number): boolean {
  return total === 40;
}

export function getListeningBandEstimate(correct: number, total: number): number | undefined {
  if (!isFullListeningBandEligible(total)) return undefined;

  const match = LISTENING_BAND_THRESHOLDS.find((threshold) => correct >= threshold.minCorrect);
  return match?.band;
}

export function getListeningAccuracyPercent(correct: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((correct / total) * 100);
}
