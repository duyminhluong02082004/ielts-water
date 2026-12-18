// Verifies the pure helpers behind the AI Tutor mic button.
//
//   cd apps/web && npm run verify:speech-input

import { mergeTranscript, speechErrorMessage } from "../src/components/tutor/useSpeechInput";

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

if (fail) process.exit(1);
