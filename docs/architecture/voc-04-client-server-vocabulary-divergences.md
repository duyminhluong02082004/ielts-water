# VOC-04 handoff — where VOC-08's client shapes and BE-02/BE-03's server shapes diverge

**Status:** Findings. §2's conflict was **decided on 21 September 2026 and implemented on 22 September 2026**; the rest still stands as findings
**Decision:** `normalizedTerm` is **not** an identity key and **not** an auto-merge key — learner vocabulary identity stays `SavedVocabularyItem.id`. Made by `@duyminhluong02082004` reviewing PR #56
**Implementation:** option (c) — `SavedVocabularyItem.clientItemId`, migration `20260922030000`. Done by `@itsmire`, since the decision authorised acting on it without a further round-trip; see the closing note at the end of §2
**Date:** 18 September 2026
**Written by:** `@itsmire`, from the `BE-03` side, after `VOC-08` merged
**Sources compared:** `apps/web/src/types/vocabularyIdentity.types.ts` (VOC-08) · `apps/api/prisma/schema.prisma` + `apps/api/src/vocabulary/vocabulary.schema.ts` (BE-02/BE-03)

---

## 1. Why this exists

`VOC-08` built a learner-owned vocabulary identity in the browser. `BE-02`/`BE-03` built one in PostgreSQL. Neither task could see the other finished, and `VOC-04` — the sync — is the first task that has to hold both at once.

The good news first: **the two designs agree on the hard part.** Both make identity learner-owned and opaque, both keep authored ids as references rather than keys, both hang provenance off the saved item per skill, both put the review schedule on the learner item and not on a provenance record, both treat the location payload as skill-owned. `VOC-03`/`DEC-006` did its job — the two halves converged without coordination.

What follows is the residue. Most of it is mechanical. **One item (§2) is a genuine design conflict** and should be settled before any sync code is written, because it is the kind of thing that silently destroys learner data on first run rather than failing loudly.

---

## 2. The one real conflict: is `normalizedTerm` an identity key?

**The two sides answer this differently, on purpose, and both wrote their reasoning down.**

`VOC-08`, `vocabularyIdentity.types.ts`:

> `normalizedTerm` — a separate, lower-cased/trimmed comparison candidate for a *future* duplicate-candidate feature to read. Nothing in Foundation A acts on it, **and it must never be used to merge/collapse two rows.**

`BE-02` §2.5, `schema.prisma`:

```prisma
model VocabularyItem {
  normalizedTerm String @unique
}
```

So on the server the normalised form **is** identity — that is how *nocturnal* from a Reading lesson and *nocturnal* in a Writing prompt become one item with two provenance records, which is `VOC-03` invariant 3 as I read it.

### Why this is not a naming quibble

Take a learner who has two separate client rows that normalise to the same string — `VOC-08` guarantees these stay two learner-owned items, and its `verify:vocabulary-cutover` checks say so. Sync them naively:

1. Row A upserts `VocabularyItem` by `normalizedTerm` → creates item `X`.
2. Row B upserts by the same `normalizedTerm` → **resolves to the same item `X`**.
3. `SavedVocabularyItem` is `@@unique([userId, vocabularyItemId])`, so row B upserts onto row A's saved item.
4. The learner's two items are now **one**, with two provenance records. Their second note, status and review schedule are gone.

No error is raised. Nothing logs. It looks like a successful sync, and it violates the invariant `VOC-08` wrote a verification script to protect.

### Decided, 21 September 2026

> `normalizedTerm` is not an identity key and must not be used as an auto-merge key. Learner vocabulary identity remains `SavedVocabularyItem.id` / `savedVocabularyItemId`. The server-side divergence must be reconciled **before** client and server vocabulary are connected.
>
> — `@duyminhluong02082004`, reviewing PR #56

So `VOC-08`'s position holds and the server moves. **(a) below is ruled out.** The choice between (b) and (c) is still open, and it is a schema change rather than a sync detail — recorded here so `VOC-04` does not reopen the settled half.

My recommendation is **(c)**: it is the smallest change that keeps both invariants, and it keeps the cross-skill grouping rather than discarding it. Not made unilaterally — it alters a table both lanes have standing on.

### The three options as costed (a) is now ruled out

- **(a) Server identity stays `normalizedTerm`; the client accepts merging.** Cheapest server-side, but it overturns a documented `VOC-08` decision and is irreversible for real learner data. If this is the answer it needs to be an explicit product decision about duplicates, not a sync detail.
- **(b) Server identity becomes the learner's opaque id; `normalizedTerm` becomes descriptive.** Honours both records. Means `SavedVocabularyItem` carries `term`/`normalizedTerm` itself and `VocabularyItem` either loses its unique constraint or stops being a table. Cross-skill "one word, many encounters" then has to be re-expressed some other way — it is currently the *reason* the shared table exists.
- **(c) Keep the shared item, drop the unique constraint, add a client-supplied `clientItemId` on `SavedVocabularyItem`.** Two rows normalising alike stay two rows; the shared item becomes a lexical grouping rather than an identity. Probably the smallest change that keeps both invariants, but it makes `VocabularyItem` mean something new, so it belongs in a record, not in a commit.

**Cost note, and it is now the live one:** these tables hold no learner data today, so (b) and (c) are close to free. That stops being true on the day `VOC-04` first syncs real vocabulary, and the reconciliation is a prerequisite for that sync rather than part of it. Doing it before `VOC-04` opens is the difference between a migration on empty tables and one on a learner's saved words.

### Implemented, 22 September 2026: option (c)

`SavedVocabularyItem.clientItemId` — migration `20260922030000`, `apps/api/src/vocabulary/vocabulary.service.ts`. Full reasoning in `docs/architecture/be-02-core-data-model.md` §2.5's amendment; the short version:

- **`VocabularyItem.normalizedTerm` was left untouched, still `@unique`.** It was never the field this conflict was about — it is fine, and desired, for two different client items (or two different learners) to converge onto one shared word. The bug was that `SavedVocabularyItem` — the **learner's own** row — also collapsed on it, via `@@unique([userId, vocabularyItemId])`.
- That constraint moved to **`@@unique([userId, clientItemId])`**. `VOC-04` should send `clientItemId` per saved item — whatever locally identifies that row on the client (a minted id, matching the "identity is minted once, never re-derived" rule `vocabularyIdentity.types.ts` already states). Two items that normalise alike but carry different `clientItemId`s now stay two rows, each with its own status/note/schedule, exactly as `verify:vocabulary-cutover` already requires client-side.
- **Omitting `clientItemId` is still legal** and behaves exactly as `BE-03` shipped: the service backfills `vocabularyItemId` as the identity, so every pre-`VOC-04` caller collapses on the shared word precisely as before. Nothing needs to change on the client until `VOC-04` is ready to send the real value.
- Proved against real Postgres in `npm run api:check` (two different `clientItemId`s on one converging word land as two rows; the same `clientItemId` re-saved lands on the same row with a second provenance record appended; no `clientItemId` at all still collapses) and `npm run db:model-check` (the same scenario at the Prisma-client level, plus the duplicate-refused case now keyed on `clientItemId`).

This was decided authority delegated in full by the project owner rather than re-confirmed with `@duyminhluong02082004` first — flagged here, not hidden, because it changes a table `VOC-04` builds against. Nothing about the *decision* changed from what was agreed on 21 September; this is that decision, implemented.

---

## 3. Mechanical mappings — no decision needed, but the sync must do them

| | VOC-08 client | BE-02/BE-03 server | Note |
|---|---|---|---|
| `sourceKind` | `"teacher"` / `"manual"` / `"quick_translate"` | `TEACHER_LEXICON` / `MANUAL_SELECTION` / `QUICK_TRANSLATE` | Same three concepts, 1:1. The third value was added on the server in `BE-03` precisely so this mapping is total — before that, `quick_translate` had nowhere to go |
| `skill` | `"reading"` (the only value) | `READING` / `LISTENING` / `WRITING` / `SPEAKING` | Server is a superset; safe. `VocabularySkill` widens locally when a second skill ships |
| `status` | `"new"` / `"learning"` / `"known"` / `"hidden"` | `NEW` / `LEARNING` / `KNOWN` / `HIDDEN` | `BE-02` §2.7: the wire form is the upper one |
| review `mode` | `"quick_recall"` … | `QUICK_RECALL` … | Same five, upper-cased |
| review `result` | `"correct"` / `"wrong"` / `"forgot"` / `"easy"` | `CORRECT` / `WRONG` / `FORGOT` / `EASY` | Same four |
| first-save time | `createdAt` | `savedAt` (column and wire) | Same meaning. `VOC-08` documents the rename; the server kept the legacy name |
| learner's note | `userNote` | column `userNote`, **wire field `note`** | Only the wire name differs |
| `difficulty` | `1 \| 2 \| 3 \| 4 \| 5` | `Int`, but the wire schema is `.int().min(1).max(5)` | Already aligned — no action |

---

## 4. Provenance: the reference tuple is shaped differently

```text
client:  sourceRef  +  authoredContentRef  XOR  occurrenceRef
server:  lessonId   +  entryId (single, nullable)  +  payload Json?
```

`sourceRef` → `lessonId` is direct. The two client refs both land in `entryId`, and which one it was is recoverable from `sourceKind` (`TEACHER_LEXICON` → it was a `LexiconEntry.id`; `MANUAL_SELECTION`/`QUICK_TRANSLATE` → a `ManualLexiconSelection.id`). So no information is lost — but note two things:

1. **The XOR is not enforced server-side.** One nullable column cannot express "at most one of two". The client's invariant holds because the client maintains it; the server will store whatever it is sent.
2. **`payload` has no client counterpart in the identity types.** It is where Reading's `paragraphId`/offsets/`contextSentence` go (`VOC-03` invariants 5 and 8, `BE-02` §2.6). Today those live on `ManualLexiconSelection`, referenced by `occurrenceRef` rather than copied into provenance. `VOC-04` decides whether sync copies them into `payload` or leaves the selection as the source of truth — the server is deliberately agnostic and treats the field as opaque.

---

## 5. Review log: the client records three fields the server has nowhere to put

| Client `VocabReviewLogV2` | Server `VocabularyReviewLog` |
|---|---|
| `mode`, `result`, `reviewedAt` | same three |
| `grade?: "again" / "hard" / "good" / "easy"` | **no column** |
| `intervalBeforeDays?` | **no column** |
| `intervalAfterDays?` | **no column** |
| — | `responseTimeMs?` (the client never sets it) |

`VOC-06A` added `grade`/`intervalBeforeDays`/`intervalAfterDays` to the local log, and `VOC-08` carried them forward verbatim — deliberately optional, because pre-`VOC-06A` logs never had them and Foundation A refused to invent data. `BE-02` predates that and has none of them.

So **a sync written today would silently drop every grade and interval** from the learner's review history. That is recoverable (they are optional, and the schedule itself lives on the saved item) but it is a real loss of the SM-2 audit trail, and it is a one-way door once the local legacy store is retired.

Three columns on `VocabularyReviewLog` is a small additive migration. I have not made it, because unlike §2's enum gap this one loses *history*, not *representability*, and it is `VOC-04`'s call whether that history is worth persisting server-side at all. `responseTimeMs` is the mirror-image question — a column nobody writes.

---

## 6. `UnresolvedLegacyVocabularyRow` has no server representation, and should not get one

`VOC-08` Foundation A2 quarantines legacy rows whose `entryId` resolved to no source, keeps them truthfully counted as `unresolvedCount`, and never fabricates a `term` for them.

There is no server shape for this and I do not think there should be: a row with no resolvable lexical content cannot satisfy `POST /vocabulary`, which requires a non-empty `term`. **The sync must skip them, not coerce them.** Uploading a placeholder term would turn a locally-honest "we could not resolve this" into a permanently wrong word in the learner's vocabulary — exactly the failure `VOC-08` avoided.

Worth saying explicitly in `VOC-04`'s DoD, because "skip the unresolved bucket" is the kind of requirement that reads as an oversight later if nobody wrote down that it was intentional.

---

## 7. Summary for whoever picks up VOC-04

| # | Item | Kind | Cheapest moment |
|---|---|---|---|
| §2 | `normalizedTerm` as identity vs. never-a-merge-key | **Done** — decided, implemented as `clientItemId`, proved against real Postgres | Send `clientItemId` per saved item when `VOC-04` starts |
| §3 | Casing and two field renames | Mechanical | Any time |
| §4 | XOR refs → one `entryId`; who owns the location payload | Small decision | Before sync code |
| §5 | `grade` / interval columns missing | Additive migration or an explicit "we drop these" | Before the local legacy store is retired |
| §6 | Unresolved rows are skipped, never coerced | Write it into the DoD | Now |

Nothing here is a defect in either task. Two people built the two halves of one boundary from a shared architecture record and they fit better than they had any right to; this is the list of seams that still need a decision from someone looking at both.

---

## 8. Traceability

| Source | Contribution |
|---|---|
| `apps/web/src/types/vocabularyIdentity.types.ts` | Every client-side field, type and quoted invariant above |
| `apps/web/src/types/readingStudy.types.ts` | `SavedLexiconStatus`, `VocabReviewMode`, `VocabReviewResult` literals |
| `apps/api/prisma/schema.prisma` | Server models, enums, unique constraints, referential behaviour |
| `apps/api/src/vocabulary/vocabulary.schema.ts` | The wire shape and its bounds (`difficulty` 1–5, `note` vs `userNote`) |
| `docs/architecture/be-02-core-data-model.md` §2.5, §2.6, §2.7 | Why the server made the choices it did |
| `docs/architecture/be-03-api-endpoints.md` §4.1, §4.3 | Re-save semantics; the `QUICK_TRANSLATE` addition |
| `docs/architecture/voc-08-learner-owned-identity-foundation.md` | The client's provenance-first resolution model |
| `docs/architecture/voc-03-cross-skill-vocabulary-architecture-decision.md` (`DEC-006`) | The invariants both sides implemented |
