/**
 * Thin wrapper around the Web Speech API's speechSynthesis — the single
 * place every "listen" button in Study Mode goes through. Always speaks
 * the entry's own text; never invents audio from IPA or any other
 * derived field.
 */
export function speakEntryText(text: string, lang: "en-GB" | "en-US" = "en-GB") {
  if (!isSpeechSynthesisSupported()) return false;

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);

  utterance.lang = lang;
  utterance.rate = 0.88;

  window.speechSynthesis.speak(utterance);

  return true;
}

export function isSpeechSynthesisSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}
