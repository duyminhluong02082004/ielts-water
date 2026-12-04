// ADM-02 — pins the three things the "hidden while I was working" path depends on:
//   1. the local-draft lookup finds drafts written by the REAL save functions of Reading (scoped and legacy
//      keys), Listening (full test and `slug:section-n`) and Writing, only when begun before the hide;
//   2. the Listening and Writing start requests carry the real start time (the API refuses a hidden lesson
//      without it);
//   3. nothing else is matched (another lesson, a draft begun after the hide, malformed data).
//
//   cd apps/web && npm run verify:local-draft-gate

const store = new Map<string, string>();
const fakeStorage = {
  get length() {
    return store.size;
  },
  key: (index: number) => [...store.keys()][index] ?? null,
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
};
(globalThis as unknown as { window: unknown }).window = { localStorage: fakeStorage, dispatchEvent: () => true };

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    pass += 1;
    console.log(`  ok    ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function main() {
  const { hasDraftBegunBefore } = await import("../src/lib/content/localDraftLookup");
  const { decideGate } = await import("../src/lib/content/gateDecision");
  const { listeningStartRequest, writingStartRequest } = await import("../src/lib/content/startRequests");
  const { saveReadingAttemptDraft } = await import("../src/storage/reading-exam/attemptDraftStorage");
  const { saveListeningAttemptDraft } = await import("../src/lib/listening-exam/attemptDraftStorage");
  const { saveWritingDraft } = await import("../src/storage/writing/writingDraftStorage");

  const hiddenAt = Date.parse("2026-12-05T10:00:00.000Z");
  const early = "2026-12-05T09:00:00.000Z";
  const late = "2026-12-05T11:00:00.000Z";
  const reading = (lessonId: string, startedAt: string, scoped: boolean) =>
    saveReadingAttemptDraft({
      lessonId,
      answers: { 1: "A" },
      annotations: [],
      startedAt,
      ...(scoped ? { attemptMode: "PRACTICE", scopeConfig: { scopeId: "passage-1" } } : {}),
    } as unknown as Parameters<typeof saveReadingAttemptDraft>[0]);

  // Reading: current (scoped) key and legacy key
  reading("urban-demo", early, true);
  check("reading: scoped-key draft begun before the hide is found", hasDraftBegunBefore("READING", "urban-demo", fakeStorage, hiddenAt));
  check("reading: a different lesson is not matched", !hasDraftBegunBefore("READING", "kakapo-demo", fakeStorage, hiddenAt));
  store.clear();
  reading("urban-demo", early, false);
  check("reading: legacy-key draft is found", hasDraftBegunBefore("READING", "urban-demo", fakeStorage, hiddenAt));
  store.clear();
  reading("urban-demo", late, true);
  check("reading: a draft begun AFTER the hide is not found", !hasDraftBegunBefore("READING", "urban-demo", fakeStorage, hiddenAt));
  store.clear();
  store.set("ielts-water:reading-attempt-draft:urban-demo:PRACTICE:x", "{not json");
  check("reading: malformed data is ignored", !hasDraftBegunBefore("READING", "urban-demo", fakeStorage, hiddenAt));
  store.clear();

  // Listening: full test and section practice
  saveListeningAttemptDraft("lis-test", { answers: { 1: "a" }, startedAt: hiddenAt - 60_000 });
  check("listening: full-test draft before the hide is found", hasDraftBegunBefore("LISTENING", "lis-test", fakeStorage, hiddenAt));
  store.clear();
  saveListeningAttemptDraft("lis-test:section-3", { answers: { 1: "a" }, startedAt: hiddenAt - 60_000 });
  check("listening: section-practice draft (slug:section-n) is found", hasDraftBegunBefore("LISTENING", "lis-test", fakeStorage, hiddenAt));
  check("listening: another test is not matched", !hasDraftBegunBefore("LISTENING", "lis-test-2", fakeStorage, hiddenAt));
  store.clear();
  saveListeningAttemptDraft("lis-test", { answers: { 1: "a" }, startedAt: hiddenAt + 60_000 });
  check("listening: a draft begun after the hide is not found", !hasDraftBegunBefore("LISTENING", "lis-test", fakeStorage, hiddenAt));
  store.clear();

  // Writing
  saveWritingDraft({ promptId: "wrt-1", mode: "TIMED", text: "x", startedAt: early, elapsedSeconds: 5 });
  check("writing: draft before the hide is found", hasDraftBegunBefore("WRITING", "wrt-1", fakeStorage, hiddenAt));
  check("writing: another prompt is not matched", !hasDraftBegunBefore("WRITING", "wrt-2", fakeStorage, hiddenAt));
  store.clear();
  saveWritingDraft({ promptId: "wrt-1", mode: "TIMED", text: "x", startedAt: late, elapsedSeconds: 5 });
  check("writing: a draft begun after the hide is not found", !hasDraftBegunBefore("WRITING", "wrt-1", fakeStorage, hiddenAt));

  // Start requests carry the real start time
  const started = Date.parse(early);
  const lis = listeningStartRequest({ mode: "FULL_TEST", contentRef: "lis-test", startedAtMs: started });
  check("listening start request: startedAt is the draft's start, as ISO", lis.startedAt === early && lis.lessonId === "lis-test" && lis.mode === "EXAM", JSON.stringify(lis));
  check("listening start request: section practice is PRACTICE and keeps slug:section-n", (() => {
    const request = listeningStartRequest({ mode: "SECTION_PRACTICE", contentRef: "lis-test:section-2", startedAtMs: started });
    return request.mode === "PRACTICE" && request.lessonId === "lis-test:section-2" && request.startedAt === early;
  })());
  const wrt = writingStartRequest({ promptId: "wrt-1", draftMode: "UNTIMED", draftStartedAt: early });
  check("writing start request: startedAt is the draft's start and the mode is kept", wrt.startedAt === early && wrt.lessonId === "wrt-1" && JSON.stringify(wrt.scopeConfig) === '{"mode":"UNTIMED"}', JSON.stringify(wrt));
  // lower bound: a draft begun more than 24 h before the hide is not honoured (the API refuses it too)
  saveWritingDraft({ promptId: "wrt-1", mode: "TIMED", text: "x", startedAt: new Date(hiddenAt - 25 * 3_600_000).toISOString(), elapsedSeconds: 5 });
  check("writing: a draft begun more than 24 h before the hide is not found", !hasDraftBegunBefore("WRITING", "wrt-1", fakeStorage, hiddenAt));
  store.clear();

  // The page gate's decision (pure)
  const base = { status: "HIDDEN" as "PUBLISHED" | "DRAFT" | "HIDDEN" | "ARCHIVED" | null, readable: false, startable: false, preview: false, resumable: false, studyable: false, graceUntil: null as string | null, graceStartMarker: null as string | null };
  const grace = { graceUntil: "2026-12-06T10:00:00.000Z", graceStartMarker: "2026-12-05T09:59:59.000Z" };
  const open = { blocked: false, preview: false, localDraft: null };
  const decide = (skill: "READING" | "LISTENING" | "WRITING" | "SPEAKING", access: Partial<typeof base> | null, options?: { study?: boolean }) =>
    decideGate(skill, access ? { ...base, ...access } : null, options);
  check("gate: published (startable) is open", JSON.stringify(decide("READING", { status: "PUBLISHED", startable: true })) === JSON.stringify(open));
  check("gate: API unreachable fails open", JSON.stringify(decide("LISTENING", null)) === JSON.stringify(open));
  check("gate: hidden with no draft and no window is blocked", decide("LISTENING", {}).blocked === true);
  check("gate: admin on hidden content is a preview", (() => { const d = decide("WRITING", { preview: true, readable: true }); return d.preview && !d.blocked; })());
  check("gate: admin on a DRAFT is a preview too", (() => { const d = decide("WRITING", { status: "DRAFT", preview: true, readable: true }); return d.preview && !d.blocked; })());
  check("gate: a draft in progress on the server gets in", JSON.stringify(decide("SPEAKING", { resumable: true, readable: true })) === JSON.stringify(open));
  check("gate: inside the window, Reading/Listening/Writing hand over to the local-draft check", (["READING", "LISTENING", "WRITING"] as const).every((skill) => {
    const d = decide(skill, { ...grace });
    return !d.blocked && d.localDraft?.marker === grace.graceStartMarker && d.localDraft.until === grace.graceUntil;
  }));
  check("gate: Speaking has no local drafts, so it stays blocked", decide("SPEAKING", { ...grace }).blocked === true);
  check("gate: study mode lets a finished attempt in, and does not offer a local draft", (() => {
    const study = decide("READING", { studyable: true, ...grace }, { study: true });
    const noAttempt = decide("READING", { ...grace }, { study: true });
    return JSON.stringify(study) === JSON.stringify(open) && noAttempt.blocked && noAttempt.localDraft === null;
  })());
  check("gate: study right does not open the exam", decide("READING", { studyable: true }).blocked === true);


  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail > 0) process.exitCode = 1;
}

void main();
