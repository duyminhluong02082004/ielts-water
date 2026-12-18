// Verifies the pure helpers behind the AI Tutor mic button.
//
//   cd apps/web && npm run verify:speech-input

import { createRecognitionSession, mergeTranscript, speechErrorMessage, type SpeechRecognitionCtor } from "../src/components/tutor/useSpeechInput";

let fail = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = actual === expected;
  if (!ok) fail += 1;
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : ` (got ${JSON.stringify(actual)})`}`);
}

check("empty base, final only", mergeTranscript("", "hello there"), "hello there");
check("appends to typed text with one space", mergeTranscript("What is ", "band 7"), "What is band 7");
check("final then interim", mergeTranscript("Q:", " a", " b"), "Q: a b");
check("nothing spoken keeps base", mergeTranscript("keep me ", "", ""), "keep me ");
check("collapses inner whitespace", mergeTranscript("", "  a   b "), "a b");
check("not-allowed message", speechErrorMessage("not-allowed")?.startsWith("Trình duyệt chưa cho phép"), true);
check("service-not-allowed same", speechErrorMessage("service-not-allowed"), speechErrorMessage("not-allowed"));
check("no-speech message", speechErrorMessage("no-speech"), "Chưa nghe thấy gì, thử nói lại nhé.");
check("aborted is silent", speechErrorMessage("aborted"), null);
check("unknown is generic", typeof speechErrorMessage("weird"), "string");

// Fake engine to check the session wiring.
class FakeRec {
  static last: FakeRec | null = null;
  lang = "";
  continuous = true;
  interimResults = false;
  onresult: ((e: { results: { length: number; [i: number]: { isFinal: boolean; length: number; [j: number]: { transcript: string } } } }) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  started = 0;
  aborted = 0;
  stopped = 0;
  constructor() {
    FakeRec.last = this;
  }
  start() {
    this.started += 1;
  }
  stop() {
    this.stopped += 1;
  }
  abort() {
    this.aborted += 1;
  }
  emit(text: string, isFinal: boolean) {
    this.onresult?.({ results: { length: 1, 0: { isFinal, length: 1, 0: { transcript: text } } } });
  }
}
const Ctor = FakeRec as unknown as SpeechRecognitionCtor;
function make() {
  const texts: string[] = [];
  const errors: (string | null)[] = [];
  let ended = 0;
  const session = createRecognitionSession(Ctor, { lang: "vi-VN", base: "Hi", onText: (t) => texts.push(t), onError: (e) => errors.push(e), onEnd: () => (ended += 1) });
  return { session, texts, errors, ended: () => ended, rec: FakeRec.last as FakeRec };
}

{
  const a = make();
  check("session configures engine", a.rec.interimResults && !a.rec.continuous && a.rec.lang === "vi-VN" && a.rec.started === 1, true);
  a.rec.emit("there", false);
  a.session.stop();
  a.rec.emit("there friend", true);
  check("results before cancel merge into base", a.texts.join("|"), "Hi there|Hi there friend");
  check("stop does not abort", a.rec.aborted, 0);
}
{
  const b = make();
  b.session.cancel();
  b.rec.onresult?.({ results: { length: 1, 0: { isFinal: true, length: 1, 0: { transcript: "late" } } } });
  b.rec.onerror?.({ error: "network" });
  b.rec.onend?.();
  check("cancel aborts engine", b.rec.aborted, 1);
  check("late result after cancel is ignored", b.texts.length, 0);
  check("late error/end after cancel ignored", b.errors.length + b.ended(), 0);
}
{
  const c = make();
  c.rec.onend?.();
  c.rec.onend?.();
  check("onend reported once", c.ended(), 1);
}

if (fail) process.exit(1);
