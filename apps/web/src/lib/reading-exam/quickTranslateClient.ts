import { getApiBaseUrl } from "../api/apiConfig";

// RD-22B: the browser-side caller for apps/api's already-built
// POST /api/v1/quick-translate (RD-22A) — the first fetch() call this app
// makes to apps/api. Deliberately returns a typed result instead of
// throwing: every failure kind (provider not configured, provider
// failure, timeout, network/CORS) collapses to the same learner-facing
// "can't translate right now" state (see PracticeVocabularyAssist), so
// callers never need a try/catch, only a switch on `ok`.
export type QuickTranslateFailureKind =
  | "unavailable"
  | "provider_failure"
  | "timeout"
  | "invalid_request"
  | "network";

export type QuickTranslateClientResult =
  | { ok: true; translatedText: string }
  | { ok: false; kind: QuickTranslateFailureKind };

export async function requestQuickTranslate({
  text,
  context,
}: {
  text: string;
  context: string;
}): Promise<QuickTranslateClientResult> {
  let response: Response;

  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/quick-translate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, context }),
    });
  } catch {
    // Covers both a genuine network failure and a CORS rejection — the
    // browser's fetch() surfaces both identically as a rejected promise
    // with no usable status code.
    return { ok: false, kind: "network" };
  }

  if (response.ok) {
    const body = (await response.json()) as { translatedText: string };
    return { ok: true, translatedText: body.translatedText };
  }

  if (response.status === 503) return { ok: false, kind: "unavailable" };
  if (response.status === 504) return { ok: false, kind: "timeout" };
  if (response.status === 400) return { ok: false, kind: "invalid_request" };

  // 502 and any other non-success status (including a genuinely
  // unexpected one) all map to the same generic provider-failure state —
  // never surfaced with provider/backend detail to the learner.
  return { ok: false, kind: "provider_failure" };
}
