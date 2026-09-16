import type { QuickTranslateConfig } from "../quick-translate.env";

// RD-22A: the ONE file that knows DeepL's request/response shape, auth
// header, and host convention. quick-translate.service.ts calls only
// `translateWithDeepL` below — a future provider swap (or adding a
// second provider) touches this file and its call site, never the
// controller, the request schema, or the Assist-economy/save wiring
// that lands in a later checkpoint. Deliberately a single function, not
// a provider registry/strategy interface — RD-22A is one fixed provider,
// not a "generic translation platform".

const FIXED_SOURCE_LANG = "EN";
const FIXED_TARGET_LANG = "VI";
const TRANSLATE_PATH = "/v2/translate";

export type TranslateWithDeepLInput = {
  text: string;
  context: string;
  config: QuickTranslateConfig;
};

export class TranslationProviderTimeoutError extends Error {
  constructor() {
    super("DeepL request timed out");
    this.name = "TranslationProviderTimeoutError";
  }
}

export class TranslationProviderUnavailableError extends Error {
  // `cause` deliberately kept out of the message — logged separately by
  // the caller, never forwarded to an HTTP client (no credential/provider
  // internals leak into a response body).
  constructor(message: string) {
    super(message);
    this.name = "TranslationProviderUnavailableError";
  }
}

// DeepL's actual v2 response shape for a single-text request. Only the
// one field this module needs is modelled — see PLAT-02 §4.3's
// "unknown fields are ignored" principle applied to a response we
// consume, not just one we produce.
type DeepLTranslateResponse = {
  translations?: { text?: unknown }[];
};

export async function translateWithDeepL({
  text,
  context,
  config,
}: TranslateWithDeepLInput): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);

  let response: Response;

  try {
    response = await fetch(`${config.baseUrl}${TRANSLATE_PATH}`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `DeepL-Auth-Key ${config.apiKey}`,
      },
      body: JSON.stringify({
        text: [text],
        context,
        source_lang: FIXED_SOURCE_LANG,
        target_lang: FIXED_TARGET_LANG,
      }),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new TranslationProviderTimeoutError();
    }

    throw new TranslationProviderUnavailableError(
      `DeepL request failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    // DeepL's own status/body (e.g. 456 quota exceeded, 403 auth
    // failure, 429 rate limit) is never forwarded verbatim — the caller
    // logs this message server-side and returns a generic controlled
    // error to the client.
    throw new TranslationProviderUnavailableError(
      `DeepL responded with status ${response.status}`,
    );
  }

  let body: DeepLTranslateResponse;

  try {
    body = (await response.json()) as DeepLTranslateResponse;
  } catch {
    throw new TranslationProviderUnavailableError(
      "DeepL response was not valid JSON",
    );
  }

  const translatedText = body.translations?.[0]?.text;

  if (typeof translatedText !== "string" || translatedText.length === 0) {
    throw new TranslationProviderUnavailableError(
      "DeepL response did not include a translation",
    );
  }

  return translatedText;
}
