// Pure decisions for the entry-test page (PLAN-03): which step follows saving a goal, and whether a test may start.
// A learner inside the retake cooldown can still edit their goal, but must not be walked into a 30-minute test
// that the server would refuse.

export type FlowState = { hasResult: boolean; retakeAvailable: boolean };

/** Editing the goal of a learner who has a result and cannot retake yet returns to the result, not into the test. */
export function stepAfterGoalSaved(state: FlowState): "intro" | "result" {
  return state.hasResult && !state.retakeAvailable ? "result" : "intro";
}

/** False for someone who already has a result and is inside the cooldown. */
export function canStartTest(state: FlowState): boolean {
  return !state.hasResult || state.retakeAvailable;
}

/** "?goal=1" opens the goal editor directly (for a learner with a result); "?retake=1" goes to the intro when a sitting is open. */
export function entryStep(state: FlowState & { hasGoal: boolean }, params: { goal: boolean; retake: boolean }): "goal" | "intro" | "result" {
  if (!state.hasResult) return "goal";
  if (params.goal) return "goal";
  if (params.retake && state.hasGoal && state.retakeAvailable) return "intro";
  return "result";
}
