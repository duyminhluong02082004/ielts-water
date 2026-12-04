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
const sessionStore = new Map<string, string>();
const fakeSession = { getItem: (key: string) => sessionStore.get(key) ?? null, setItem: (key: string, value: string) => void sessionStore.set(key, value), removeItem: (key: string) => void sessionStore.delete(key) };
(globalThis as unknown as { window: unknown }).window = { localStorage: fakeStorage, sessionStorage: fakeSession, dispatchEvent: () => true };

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


  // ---- Reading: resume a Practice draft, submit, and the server is sent the ORIGINAL start (B1) ----
  {
    const { resumeStartTimes } = await import("../src/lib/reading-exam/resumeStartTimes");
    const { syncReadingAttemptOutcome } = await import("../src/lib/reading/syncReadingAttempt");
    const { loadReadingAttemptDraft } = await import("../src/storage/reading-exam/attemptDraftStorage");
    const original = "2026-12-05T09:00:00.000Z";
    const resumeNow = Date.parse("2026-12-05T11:00:00.000Z"); // after the hide at 10:00
    const first = resumeStartTimes({ startedAt: original }, { durationSeconds: 1200, remainingSeconds: 900 }, resumeNow);
    check("reading resume: the countdown start is synthetic (now minus time used)", first.timerStartedAt === new Date(resumeNow - 300_000).toISOString());
    check("reading resume: the original start is kept", first.originalStartedAt === original);
    // The draft is then saved again with the synthetic start; a SECOND resume must still know the original.
    const second = resumeStartTimes({ startedAt: first.timerStartedAt, originalStartedAt: first.originalStartedAt }, { durationSeconds: 1200, remainingSeconds: 800 }, resumeNow + 60_000);
    check("reading resume (twice): still the original start", second.originalStartedAt === original);
    check("reading resume: untimed / strict keeps the real start for both", (() => {
      const t = resumeStartTimes({ startedAt: original }, null, resumeNow);
      return t.timerStartedAt === original && t.originalStartedAt === original;
    })());
    check("reading resume: an older draft (no original) falls back to its startedAt", resumeStartTimes({ startedAt: original }, null, resumeNow).originalStartedAt === original);

    // The real storage round-trips the field, and the gate lookup uses it (the synthetic startedAt is AFTER the hide)
    store.clear();
    saveReadingAttemptDraft({ lessonId: "urban-demo", answers: { 1: "A" }, annotations: [], startedAt: first.timerStartedAt, originalStartedAt: first.originalStartedAt, attemptMode: "PRACTICE", scopeConfig: { scopeId: "s" } } as unknown as Parameters<typeof saveReadingAttemptDraft>[0]);
    check("reading draft: originalStartedAt survives the real save/load", loadReadingAttemptDraft({ lessonId: "urban-demo", attemptMode: "PRACTICE", scopeId: "s" })?.originalStartedAt === original);
    check("reading gate: a resumed draft (synthetic startedAt after the hide) is still found via its original start", hasDraftBegunBefore("READING", "urban-demo", fakeStorage, hiddenAt));
    store.clear();

    // What is sent to the server on submit
    const sent: { url: string; body: Record<string, unknown> }[] = [];
    let respond: (url: string) => { status: number; body: unknown } = () => ({ status: 201, body: { id: "srv-1", status: "IN_PROGRESS" } });
    (globalThis as unknown as { fetch: unknown }).fetch = async (url: string, init?: { body?: string }) => {
      sent.push({ url, body: init?.body ? JSON.parse(init.body) : {} });
      const answer = respond(url);
      return { ok: answer.status < 400, status: answer.status, json: async () => answer.body };
    };
    const attempt = {
      id: "local-1", userId: "u", examType: "IELTS", skill: "READING", lessonId: "urban-demo", mode: "PRACTICE", status: "SUBMITTED",
      startedAt: first.originalStartedAt, submittedAt: "2026-12-05T11:20:00.000Z", timeSpentSeconds: 1200, score: 1, maxScore: 1, responses: [],
    } as unknown as Parameters<typeof syncReadingAttemptOutcome>[0];
    const outcome = await syncReadingAttemptOutcome(attempt);
    const start = sent.find((call) => call.url.endsWith("/attempts"));
    check("reading submit: the start request carries the ORIGINAL startedAt and the browser attempt id", start?.body.startedAt === original && start?.body.clientRef === "local-1", JSON.stringify(start?.body));
    check("reading submit: a saved attempt reports saved", outcome === "saved");
    respond = () => ({ status: 410, body: { error: { code: "CONTENT_HIDDEN" } } });
    check("reading submit: a refused save (410) is 'failed', which the page tells the learner about", (await syncReadingAttemptOutcome(attempt)) === "failed");
    respond = () => ({ status: 401, body: {} });
    check("reading submit: signed out is not an error to report", (await syncReadingAttemptOutcome(attempt)) === "signed-out");
  }

  // ---- the "not saved to your account" banner path ----
  {
    const { markAccountSaveFailed, hasAccountSaveFailed, retryAccountSave } = await import("../src/lib/content/accountSaveNotice");
    check("banner: nothing flagged, nothing shown", !hasAccountSaveFailed("READING", "a1"));
    markAccountSaveFailed("READING", "a1");
    check("banner: a failed save is flagged for that attempt only", hasAccountSaveFailed("READING", "a1") && !hasAccountSaveFailed("READING", "a2") && !hasAccountSaveFailed("WRITING", "a1"));
    check("banner: a failed retry keeps the flag", (await retryAccountSave("READING", "a1", async () => false)) === false && hasAccountSaveFailed("READING", "a1"));
    check("banner: a successful retry clears the flag", (await retryAccountSave("READING", "a1", async () => true)) === true && !hasAccountSaveFailed("READING", "a1"));
    const { resumeStartTimes } = await import("../src/lib/reading-exam/resumeStartTimes");
    const nowMs = Date.parse("2026-12-05T11:00:00.000Z");
    check("resume: a future originalStartedAt is ignored", resumeStartTimes({ startedAt: "2026-12-05T09:00:00.000Z", originalStartedAt: "2027-01-01T00:00:00.000Z" }, null, nowMs).originalStartedAt === "2026-12-05T09:00:00.000Z");
    check("resume: a garbage originalStartedAt is ignored", resumeStartTimes({ startedAt: "2026-12-05T09:00:00.000Z", originalStartedAt: "nope" }, null, nowMs).originalStartedAt === "2026-12-05T09:00:00.000Z");
  }


  {
    const n = await import("../src/lib/content/accountSaveNotice");
    n.markAccountSaveFailed("WRITING", "w1");
    check("toast: visible after a failed save", n.isAccountSaveToastVisible("WRITING", "w1"));
    n.dismissAccountSaveToast("WRITING", "w1");
    check("toast: dismissing hides it for the session but keeps the failure flag", !n.isAccountSaveToastVisible("WRITING", "w1") && n.hasAccountSaveFailed("WRITING", "w1"));
    store.clear();
    store.set("ielts-water:reading-attempt-draft:urban-demo:PRACTICE:x", JSON.stringify({ lessonId: "urban-demo", startedAt: "2026-12-05T09:00:00.000Z", originalStartedAt: "garbage" }));
    check("gate lookup: an unparseable originalStartedAt falls back to startedAt", hasDraftBegunBefore("READING", "urban-demo", fakeStorage, hiddenAt));
    store.clear();
  }


  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail > 0) process.exitCode = 1;
}

void main();
