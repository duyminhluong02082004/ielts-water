/**
 * ADM-02 — the page gate's decision as a pure function (so every branch can be tested without a server).
 * `serverAccess.contentGate` fetches the access answer and calls this.
 */
export type ContentSkill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";

export type ContentAccess = {
  status: "PUBLISHED" | "DRAFT" | "HIDDEN" | "ARCHIVED" | null;
  readable: boolean;
  startable: boolean;
  preview: boolean;
  resumable: boolean;
  studyable: boolean;
  graceUntil: string | null;
  graceStartMarker: string | null;
};

/**
 *  - `blocked`: show the "tạm ẩn" page.
 *  - `preview`: an admin looking at something learners cannot start (read-only; nothing is submitted).
 *  - `localDraft`: a draft kept on the learner's own device (Reading, Listening, Writing keep it until submit) may
 *    still be finished for 24 h after a hide. The server cannot see the device, so the page renders inside
 *    `LocalDraftGate`, which checks local storage in the browser, and loads content with `marker` as `draftStartedAt`.
 *    This is a UX gate, not a security control: the API refuses any new attempt that began after the hide.
 */
export type ContentGateDecision = { blocked: boolean; preview: boolean; localDraft: { until: string; marker: string } | null };

/** Skills whose drafts live on the device until submit. Speaking records to the server as it goes. */
const LOCAL_DRAFT_SKILLS: ContentSkill[] = ["READING", "LISTENING", "WRITING"];

export function decideGate(skill: ContentSkill, access: ContentAccess | null, options: { study?: boolean } = {}): ContentGateDecision {
  const open: ContentGateDecision = { blocked: false, preview: false, localDraft: null };
  if (!access) return open; // fail open: the API still refuses a new attempt
  if (access.startable) return open;
  // An admin looking at anything learners cannot start (hidden, archived or a draft): read-only preview.
  if (access.preview) return { ...open, preview: true };
  const hidden = access.status === "HIDDEN" || access.status === "ARCHIVED";
  if (!hidden) return open;
  // A draft in progress on the server, or (Study Mode only) a finished attempt of the learner's own, gets in.
  if (access.resumable || (options.study && access.studyable)) return open;
  if (!options.study && LOCAL_DRAFT_SKILLS.includes(skill) && access.graceUntil && access.graceStartMarker) {
    return { ...open, localDraft: { until: access.graceUntil, marker: access.graceStartMarker } };
  }
  return { ...open, blocked: true };
}
