// Shared selection-vs-click guard. A genuine click leaves the browser
// selection collapsed (or empty); a drag that created or crossed a text
// selection does not. Used to stop a text-selection drag from being
// misread as an activation of whatever control the drag started/ended on
// — originally written for PassagePanel's saved-annotation marks, and
// reused unchanged for the same class of problem on native <label>
// elements wrapping selectable answer-option text (Multiple Choice /
// Multiple Selection), where a drag-select must never toggle the radio/
// checkbox it happens to end on.
export function isGenuineClick(): boolean {
  const selection = window.getSelection();

  return !selection || selection.isCollapsed || selection.toString().length === 0;
}
