/**
 * Saved IPA strings sometimes already carry their own slashes; the UI adds
 * them. Only strips one leading and one trailing run of slashes, so a value
 * with several slash-wrapped parts ("/a/ or /b/") keeps its inner slashes and
 * the UI wrapper then shows "/a/ or /b/".
 */
export function stripIpaSlashes(ipa: string): string {
  return ipa.replace(/^\/+|\/+$/g, "");
}
