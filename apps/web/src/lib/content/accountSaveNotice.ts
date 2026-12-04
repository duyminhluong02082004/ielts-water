"use client";

/**
 * The learner's work is kept on this device first and copied to their account second. When the copy fails
 * (the lesson was hidden for good, the network dropped, the server said no) they must be told, not left
 * thinking it is in their history. A flag in sessionStorage survives the navigation to the review page.
 */
const PREFIX = "ielts-water:account-save-failed:";
export const ACCOUNT_SAVE_EVENT = "ielts-water:account-save-failed";

export function markAccountSaveFailed(skill: string, attemptId: string): void {
  try {
    window.sessionStorage.setItem(`${PREFIX}${skill}:${attemptId}`, "1");
    window.dispatchEvent(new Event(ACCOUNT_SAVE_EVENT));
  } catch {
    // Storage unavailable: nothing more to do.
  }
}

export function clearAccountSaveFailed(skill: string, attemptId: string): void {
  try {
    window.sessionStorage.removeItem(`${PREFIX}${skill}:${attemptId}`);
    window.dispatchEvent(new Event(ACCOUNT_SAVE_EVENT));
  } catch {
    // ignore
  }
}

/** Runs the retry; a success clears the flag (so the banner goes away), a failure leaves it. Returns whether it saved. */
export async function retryAccountSave(skill: string, attemptId: string, retry: () => Promise<boolean>): Promise<boolean> {
  const saved = await retry();
  if (saved) clearAccountSaveFailed(skill, attemptId);
  return saved;
}

const DISMISSED = "ielts-water:account-save-dismissed:";

/** Hides the toast for this browser session; the failure flag stays, so a later retry path still works. */
export function dismissAccountSaveToast(skill: string, attemptId: string): void {
  try {
    window.sessionStorage.setItem(`${DISMISSED}${skill}:${attemptId}`, "1");
    window.dispatchEvent(new Event(ACCOUNT_SAVE_EVENT));
  } catch {
    // ignore
  }
}

/** Failed AND not dismissed: the toast is on screen. */
export function isAccountSaveToastVisible(skill: string, attemptId: string): boolean {
  try {
    return hasAccountSaveFailed(skill, attemptId) && window.sessionStorage.getItem(`${DISMISSED}${skill}:${attemptId}`) !== "1";
  } catch {
    return false;
  }
}

export function hasAccountSaveFailed(skill: string, attemptId: string): boolean {
  try {
    return window.sessionStorage.getItem(`${PREFIX}${skill}:${attemptId}`) === "1";
  } catch {
    return false;
  }
}
