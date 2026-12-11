// PLAN-02 — which question groups the Reading start page has ticked when it opens.
//
// A link can carry a scope ("?scope=type:TRUE_FALSE_NOT_GIVEN", "passage:2", "group:<id>",
// "mixed:<a>,<b>") or the shorter alias "?type=TRUE_FALSE_NOT_GIVEN". Pure, so
// scripts/verify-plan.ts can check it without a browser. No parameter, or one we do not
// understand, keeps today's behaviour: the whole lesson.

/**
 * The slice of the lesson setup this needs: its question groups in order.
 *
 * A "type:X" scope selects whole groups whose `questionType` is X, which is only the same as "every question of type
 * X" while each group holds a single question type. That holds for all authored Reading content today;
 * scripts/verify-plan.ts checks it, so a mixed-type group fails CI instead of silently over-selecting.
 */
export type StartScopeSections = {
  passageNumber: number;
  sections: { id: string; questionType: string }[];
}[];

export type InitialStartScope = {
  /** Ids in the start client's own form: "scope-group-<section id>". */
  scopeIds: string[];
  kind: "full" | "type" | "passage" | "group" | "mixed";
  /** For kind "type": the question type that was asked for. */
  questionType?: string;
  /** The link asked for a type this lesson has no questions of (the whole lesson is chosen instead). */
  missingType?: string;
};

const groupScopeId = (sectionId: string) => `scope-group-${sectionId}`;

export function getInitialScopeIds(passages: StartScopeSections, params: { scope?: string | null; type?: string | null }): InitialStartScope {
  const sections = passages.flatMap((passage) => passage.sections.map((section) => ({ ...section, passageNumber: passage.passageNumber })));
  const all: InitialStartScope = { scopeIds: sections.map((section) => groupScopeId(section.id)), kind: "full" };

  const raw = (params.scope ?? "").trim() || (params.type ? `type:${params.type.trim()}` : "");
  if (!raw || raw === "full") return all;

  const ofType = (type: string) => sections.filter((section) => section.questionType === type);
  const ofPassage = (passageNumber: number) => sections.filter((section) => section.passageNumber === passageNumber);

  if (raw.startsWith("type:")) {
    const questionType = raw.slice("type:".length).trim().toUpperCase();
    const matches = ofType(questionType);
    if (!matches.length) return { ...all, missingType: questionType };
    return { scopeIds: matches.map((section) => groupScopeId(section.id)), kind: "type", questionType };
  }

  if (raw.startsWith("passage:")) {
    const matches = ofPassage(Number(raw.slice("passage:".length)));
    return matches.length ? { scopeIds: matches.map((section) => groupScopeId(section.id)), kind: "passage" } : all;
  }

  if (raw.startsWith("group:")) {
    const match = sections.find((section) => section.id === raw.slice("group:".length));
    return match ? { scopeIds: [groupScopeId(match.id)], kind: "group" } : all;
  }

  if (raw.startsWith("mixed:")) {
    const ids = new Set<string>();
    for (const token of raw.slice("mixed:".length).split(",").map((part) => part.trim()).filter(Boolean)) {
      const found = token.startsWith("type:")
        ? ofType(token.slice("type:".length).toUpperCase())
        : token.startsWith("passage:")
          ? ofPassage(Number(token.slice("passage:".length)))
          : sections.filter((section) => section.id === token.replace(/^group:/, ""));
      for (const section of found) ids.add(groupScopeId(section.id));
    }
    // Keep the lesson's own order, not the link's.
    const ordered = all.scopeIds.filter((id) => ids.has(id));
    return ordered.length ? { scopeIds: ordered, kind: "mixed" } : all;
  }

  return all;
}

/** Same ids, any order. */
export function sameScopeSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}
