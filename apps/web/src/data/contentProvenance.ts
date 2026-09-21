// CNT-01 — where a piece of authored content came from, as a checkable field
// rather than a free-text line.
//
// Every content type in this repo already had a `source: string`, and each one
// filled it in differently: "Demo lesson for IELTS Water", "Teacher-created
// Demo", "Composed from Urban Farming, …", "Original — written for IELTS Water".
// Read together they answer a different question each time, and none of them
// answers the one that matters: may this text be published, and on what basis?
//
// That question has a legal answer and an academic-integrity answer, and for a
// graded project both matter. So the shape below makes the claim explicit and
// makes an *undeclared* claim visible instead of silent.
//
// The one rule worth stating up front: `UNVERIFIED` is a real, usable value.
// Content whose origin nobody has established is not a bug to be hidden behind
// a confident-sounding string — it is a known-unknown, and the honest thing is
// to record it as one and keep it out of a public release. See
// docs/product/cnt-01-content-authoring-and-provenance.md §4.

export type ContentOrigin =
  /** Written for IELTS Water by the project. Nothing is owed to anyone else. */
  | "ORIGINAL"
  /** Derived from a source that permits derivation, with attribution. */
  | "ADAPTED"
  /** Out of copyright, or explicitly dedicated to the public domain. */
  | "PUBLIC_DOMAIN"
  /** Used under a licence the project actually holds. */
  | "LICENSED"
  /**
   * Origin not established. Not a placeholder for "probably fine" — it means
   * a specific person still has to answer a specific question, which is what
   * `unverifiedReason` records.
   */
  | "UNVERIFIED";

export type ContentProvenance = {
  origin: ContentOrigin;
  /**
   * Who wrote or adapted it. A person or the project — never blank, and never
   * a role like "teacher" on its own, because a role cannot be asked a
   * question later.
   */
  author: string;
  /** Required for ADAPTED, PUBLIC_DOMAIN and LICENSED. */
  sourceTitle?: string;
  sourceUrl?: string;
  /** Required for ADAPTED and LICENSED — the licence actually relied on. */
  licence?: string;
  /** Required for UNVERIFIED: what is unknown, and who can answer it. */
  unverifiedReason?: string;
  note?: string;
};

/**
 * Whether this content may appear in a public release.
 *
 * Deliberately not "whether it is legal": that is a judgement the code cannot
 * make. What it can check is whether anyone has *claimed* a basis for
 * publishing, which is the precondition for the judgement.
 */
export function mayPublish(provenance: ContentProvenance): boolean {
  return provenance.origin !== "UNVERIFIED";
}

export type ProvenanceProblem = {
  field: string;
  problem: string;
};

/**
 * Checks a provenance claim for internal consistency. It cannot verify that
 * the claim is *true* — no code can — so what it enforces is that each kind of
 * claim carries the evidence that kind of claim requires:
 *
 *   ADAPTED / LICENSED  → a named source and the licence relied on
 *   PUBLIC_DOMAIN       → a named source (so the claim can be checked)
 *   UNVERIFIED          → what is unknown, so it is actionable rather than a shrug
 *
 * An ORIGINAL claim needs only an author, because there is nothing external to
 * point at. That is also why ORIGINAL is the claim most worth being sure of.
 */
export function validateContentProvenance(
  provenance: ContentProvenance | undefined,
  label: string,
): ProvenanceProblem[] {
  const problems: ProvenanceProblem[] = [];

  if (!provenance) {
    return [{ field: label, problem: "no provenance declared at all" }];
  }

  if (!provenance.author.trim()) {
    problems.push({ field: `${label}.author`, problem: "author is required for every origin" });
  }

  const needsSource: ContentOrigin[] = ["ADAPTED", "PUBLIC_DOMAIN", "LICENSED"];
  if (needsSource.includes(provenance.origin) && !provenance.sourceTitle?.trim()) {
    problems.push({
      field: `${label}.sourceTitle`,
      problem: `origin ${provenance.origin} must name the source it came from`,
    });
  }

  const needsLicence: ContentOrigin[] = ["ADAPTED", "LICENSED"];
  if (needsLicence.includes(provenance.origin) && !provenance.licence?.trim()) {
    problems.push({
      field: `${label}.licence`,
      problem: `origin ${provenance.origin} must state the licence relied on`,
    });
  }

  if (provenance.origin === "UNVERIFIED" && !provenance.unverifiedReason?.trim()) {
    problems.push({
      field: `${label}.unverifiedReason`,
      problem: "UNVERIFIED must say what is unknown, so it is actionable",
    });
  }

  // An ORIGINAL claim with a source URL is contradictory: either it was
  // written here, or it came from somewhere. Caught because this is exactly
  // how an adapted passage quietly becomes labelled original — someone keeps
  // the reference they worked from and changes only the origin.
  if (provenance.origin === "ORIGINAL" && (provenance.sourceUrl || provenance.sourceTitle)) {
    problems.push({
      field: `${label}.origin`,
      problem: "ORIGINAL must not also cite an external source — pick ADAPTED if it was derived",
    });
  }

  return problems;
}

/** A one-line, learner-safe attribution string. */
export function formatProvenance(provenance: ContentProvenance): string {
  switch (provenance.origin) {
    case "ORIGINAL":
      return `Original — ${provenance.author}`;
    case "ADAPTED":
      return `Adapted from ${provenance.sourceTitle ?? "an external source"} (${provenance.licence ?? "licence unstated"}) — ${provenance.author}`;
    case "PUBLIC_DOMAIN":
      return `Public domain — ${provenance.sourceTitle ?? "source unstated"}`;
    case "LICENSED":
      return `Licensed from ${provenance.sourceTitle ?? "source unstated"} (${provenance.licence ?? "licence unstated"})`;
    case "UNVERIFIED":
      // Deliberately blunt. A vague string here is how undeclared content
      // ends up shipped.
      return "Provenance not established";
  }
}
