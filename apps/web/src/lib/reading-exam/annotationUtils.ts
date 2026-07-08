import type { AttemptAnnotation } from "../../types/learning.types";

export type ReadingParagraphLike = {
  id: string;
  text: string;
};

export function hasUsableAnnotationOffsets(annotation: AttemptAnnotation) {
  return (
    typeof annotation.startOffset === "number" &&
    typeof annotation.endOffset === "number" &&
    typeof annotation.paragraphId === "string" &&
    annotation.startOffset >= 0 &&
    annotation.endOffset > annotation.startOffset
  );
}

export function doRangesOverlap(
  firstStart: number,
  firstEnd: number,
  secondStart: number,
  secondEnd: number,
) {
  return firstStart < secondEnd && firstEnd > secondStart;
}

export function getParagraphTextById(
  paragraphs: ReadingParagraphLike[],
  paragraphId?: string,
) {
  if (!paragraphId) return "";

  return paragraphs.find((paragraph) => paragraph.id === paragraphId)?.text ?? "";
}

export function createTrimmedAnnotationSegment(
  annotation: AttemptAnnotation,
  startOffset: number,
  endOffset: number,
  paragraphText: string,
  segmentName: "left" | "right",
  newAnnotationId: string,
): AttemptAnnotation | null {
  const selectedText = paragraphText.slice(startOffset, endOffset);

  if (!selectedText.trim()) return null;

  return {
    ...annotation,
    id: `${annotation.id}-${segmentName}-${newAnnotationId}`,
    selectedText,
    startOffset,
    endOffset,
  };
}

export function addAnnotationWithOverlapResolution(
  currentAnnotations: AttemptAnnotation[],
  newAnnotation: AttemptAnnotation,
  paragraphs: ReadingParagraphLike[],
) {
  if (!hasUsableAnnotationOffsets(newAnnotation)) {
    return [...currentAnnotations, newAnnotation];
  }

  const paragraphText = getParagraphTextById(
    paragraphs,
    newAnnotation.paragraphId,
  );

  if (!paragraphText) {
    return [...currentAnnotations, newAnnotation];
  }

  const newStart = Math.max(
    0,
    Math.min(newAnnotation.startOffset as number, paragraphText.length),
  );

  const newEnd = Math.max(
    0,
    Math.min(newAnnotation.endOffset as number, paragraphText.length),
  );

  if (newStart >= newEnd) {
    return currentAnnotations;
  }

  const resolvedAnnotations: AttemptAnnotation[] = [];

  for (const oldAnnotation of currentAnnotations) {
    if (
      !hasUsableAnnotationOffsets(oldAnnotation) ||
      oldAnnotation.paragraphId !== newAnnotation.paragraphId
    ) {
      resolvedAnnotations.push(oldAnnotation);
      continue;
    }

    const oldStart = oldAnnotation.startOffset as number;
    const oldEnd = oldAnnotation.endOffset as number;

    if (!doRangesOverlap(oldStart, oldEnd, newStart, newEnd)) {
      resolvedAnnotations.push(oldAnnotation);
      continue;
    }

    if (oldStart < newStart) {
      const leftSegment = createTrimmedAnnotationSegment(
        oldAnnotation,
        oldStart,
        Math.min(oldEnd, newStart),
        paragraphText,
        "left",
        newAnnotation.id,
      );

      if (leftSegment) {
        resolvedAnnotations.push(leftSegment);
      }
    }

    if (oldEnd > newEnd) {
      const rightSegment = createTrimmedAnnotationSegment(
        oldAnnotation,
        Math.max(oldStart, newEnd),
        oldEnd,
        paragraphText,
        "right",
        newAnnotation.id,
      );

      if (rightSegment) {
        resolvedAnnotations.push(rightSegment);
      }
    }
  }

  const normalizedNewAnnotation: AttemptAnnotation = {
    ...newAnnotation,
    selectedText: paragraphText.slice(newStart, newEnd),
    startOffset: newStart,
    endOffset: newEnd,
  };

  return [...resolvedAnnotations, normalizedNewAnnotation];
}

export function updateAnnotationColor(
  annotations: AttemptAnnotation[],
  annotationId: string,
  color: NonNullable<AttemptAnnotation["color"]>,
): AttemptAnnotation[] {
  return annotations.map((annotation): AttemptAnnotation =>
    annotation.id === annotationId
      ? {
          ...annotation,
          color,
        }
      : annotation,
  );
}

export function deleteAnnotation(
  annotations: AttemptAnnotation[],
  annotationId: string,
): AttemptAnnotation[] {
  return annotations.filter((annotation) => annotation.id !== annotationId);
}

export function convertAnnotationToNote(
  annotations: AttemptAnnotation[],
  annotationId: string,
  noteText: string,
): AttemptAnnotation[] {
  const trimmedNote = noteText.trim();

  if (!trimmedNote) return annotations;

  return annotations.map((annotation): AttemptAnnotation =>
    annotation.id === annotationId
      ? {
          ...annotation,
          type: "NOTE",
          noteText: trimmedNote,
        }
      : annotation,
  );
}

export function removeNoteFromAnnotation(
  annotations: AttemptAnnotation[],
  annotationId: string,
): AttemptAnnotation[] {
  return annotations.map((annotation): AttemptAnnotation =>
    annotation.id === annotationId
      ? {
          ...annotation,
          type: "HIGHLIGHT",
          noteText: undefined,
        }
      : annotation,
  );
}