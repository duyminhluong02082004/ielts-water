// Shared viewport-aware placement for the small floating popovers anchored
// to a passage text selection or an inline annotation mark (RD-06). Pulled
// out of ReviewVocabularySelection so the exact same pixel math also drives
// the "click an existing saved annotation" placement in
// useReviewManualLexiconSelections — those two callers must never drift
// (a learner shouldn't see the popover jump position depending on which
// path opened it).
export type PopoverAnchorRect = {
  top: number;
  bottom: number;
  left: number;
};

export type PopoverPlacement = {
  top: number;
  left: number;
  isDocked: boolean;
};

const POPOVER_HEIGHT_ESTIMATE = 300;
const POPOVER_WIDTH_ESTIMATE = 300;
const POPOVER_VIEWPORT_MARGIN = 16;
const NARROW_VIEWPORT_WIDTH = 640;

export function computePopoverPlacement(
  anchorRect: PopoverAnchorRect,
): PopoverPlacement {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  if (viewportWidth <= NARROW_VIEWPORT_WIDTH) {
    return { top: 0, left: 0, isDocked: true };
  }

  const spaceBelow = viewportHeight - anchorRect.bottom;
  const spaceAbove = anchorRect.top;
  const fitsBelow =
    spaceBelow >= POPOVER_HEIGHT_ESTIMATE + POPOVER_VIEWPORT_MARGIN;
  const placeAbove = !fitsBelow && spaceAbove > spaceBelow;

  const rawTop = placeAbove
    ? anchorRect.top - POPOVER_HEIGHT_ESTIMATE - 8
    : anchorRect.bottom + 8;

  const maxTop = Math.max(
    POPOVER_VIEWPORT_MARGIN,
    viewportHeight - POPOVER_HEIGHT_ESTIMATE - POPOVER_VIEWPORT_MARGIN,
  );

  const top = Math.min(Math.max(rawTop, POPOVER_VIEWPORT_MARGIN), maxTop);
  const left = Math.min(
    Math.max(anchorRect.left, POPOVER_VIEWPORT_MARGIN),
    viewportWidth - POPOVER_WIDTH_ESTIMATE - POPOVER_VIEWPORT_MARGIN,
  );

  return { top, left, isDocked: false };
}
