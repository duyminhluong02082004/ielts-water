# BE-02 — Core Data Model V1

**Status:** Delivered — the first real Prisma models and the first migration
**Date:** 14 September 2026
**Scope:** Identity and role, attempts for Reading and Writing (drafts and submissions), vocabulary. Nothing else, on purpose — §4 says where the rest lives.
**Where:** `apps/api/prisma/schema.prisma`, migration `20260914040216_core_data_model_v1`
**Amended 18 September 2026:** `VocabularySourceKind` gained a third value, `QUICK_TRANSLATE` (migration `20260918022229`) — see §2.7. `Attempt` gained `bandEstimate` (migration `20260918024123`) — see §2.9. Both additive, both made in `BE-03` while these tables held no learner data.
**Amended 22 September 2026:** `SavedVocabularyItem`'s identity moved off `vocabularyItemId` onto a caller-supplied `clientItemId` (migration `20260922030000`) — see §2.5's amendment and §2.6. Closes the conflict `VOC-04`'s divergence record raised between this model and `VOC-08`'s client identity; made while these tables still held no learner data.
**Backlog task:** `BE-02` (P0) — unblocks `BE-03` (CRUD/API endpoints) and `ACC-01` (identity/auth)
**Implements, does not re-decide:** `PLAT-02` §3 (IDs, content references), `VOC-03`/`DEC-006` (vocabulary boundary), `WRT-01` §7 (a Writing submission is an attempt)

---

## 1. What this is

Seven tables, nine enums, one migration. The persistent form of the shapes `apps/web` already keeps in `localStorage` — `LearningAttempt`, `SavedLexiconItem`, `ManualLexiconSelection`, `VocabReviewLog`, `WritingDraft` — reorganised along the boundaries three earlier records drew, and nothing more.

```text
User ─┬─ Attempt ─── AttemptResponse
      │     (READING: one row per question · WRITING: one ESSAY row)
      │
      └─ SavedVocabularyItem ─┬─ VocabularyProvenance   (per skill, payload opaque)
               │              └─ VocabularyReviewLog    (on the learner item)
               └──► VocabularyItem                      (shared identity, learner-independent)
```

The backlog scoped `BE-02` deliberately: *"identity + role, Reading attempts/drafts, Vocabulary, Writing drafts/submissions. Does not immediately migrate every Assist-unlock/annotation/UI-preference field. Reserves the minimal content-reference field(s) that CNT-02 will specify in full."* This schema is that scope and no wider.

---

## 2. Decisions that are not obvious from the schema

### 2.1 One `Attempt` model for every skill, discriminated by `skill`

`WRT-01` §7 already decided that a Writing submission is a `LearningAttempt` with `skill: "WRITING"` and one `ESSAY` response — so there is no `WritingSubmission` table. Reading and Writing share `Attempt` + `AttemptResponse`; Listening and Speaking will too. What differs per skill lives in two `Json` columns:

- **`scopeConfig`** — Reading's `ReadingScopeConfig`. The API stores and returns it; only `apps/web` interprets it.
- **`draftState`** — transient per-skill state while `status = IN_PROGRESS`: Reading's timer config, remaining seconds, last active question; Writing's `TIMED`/`UNTIMED` mode and elapsed seconds. **Cleared on submit.**

Opaque JSON here is the same choice `VOC-03` made for location payloads: the shape is owned by the skill that writes it, and the database does not pretend to understand it. The alternative — a column per skill-specific field — would have put Reading's timer and Writing's word count on the same row as nullable siblings, and every new skill would widen the table.

### 2.2 A draft is an attempt that has not been submitted

No separate draft table. `status = IN_PROGRESS` with `draftState` populated *is* the draft; submitting flips the status, stamps `submittedAt`, clears `draftState`. This matches how `apps/web` already treats a Reading draft — a `ReadingAttemptDraft` becomes a `LearningAttempt` on submit — and it gives `BE-04` one record to reconcile against, not two.

Deliberately **no uniqueness constraint** on drafts (e.g. one `IN_PROGRESS` per `(user, lessonId, mode)`). `apps/web` keys Reading drafts on `(lessonId, attemptMode, scopeId)` and Writing drafts on `promptId`; which of those the server should enforce, and what happens when a learner has the same draft on two devices, is exactly `BE-04`'s question. Locking it here would pre-empt that task with a guess.

### 2.3 `lessonId` is a content reference, never a key — for Writing too

`PLAT-02` §3.2 is the rule; `Attempt.lessonId` and `VocabularyProvenance.lessonId` / `entryId` are the columns. They hold authored slugs — `kakapo-demo`, `lex-critically-endangered`, and for a Writing attempt the prompt id `wrt-t2-opinion-…` — with **no foreign key**, because the content they point at lives in Git, not in this database. An attempt whose lesson has since been renamed is still the learner's attempt; the client renders it degraded rather than the database refusing the row.

`lessonId` keeps its name for Writing prompts because `apps/web`'s `LearningAttempt.lessonId` already carries the prompt id there, per `WRT-01` §7. Renaming to `contentId` would have been tidier and would have broken the one shape both sides already agree on.

`contentVersion` (nullable, unused) is the reserved field `CNT-02` fills in. It exists now so adding it later is not a migration on tables that already hold learner data.

### 2.4 `AttemptResponse.questionId` is an `Int`, and it is still a reference

Authored question ids in lesson data are numbers (`ReadingQuestion.id: number`), unique only within a lesson. The column keeps the type the content uses, is nullable so an essay row carries none, and is never joined on. `PLAT-02` §3.2 lists exactly this field as an example of a reference that must not become a key.

### 2.5 Vocabulary identity is the normalised surface form — for V1

`VOC-03` says identity is shared and not owned by the first lesson that introduces a word, and it deliberately defers sense-level identity. The smallest faithful implementation: `VocabularyItem.normalizedTerm @unique`. *nocturnal* from the kākāpō lesson and *nocturnal* highlighted in a Writing prompt are one item, with two `VocabularyProvenance` rows.

What "normalised" means — lowercase, trimmed, whitespace collapsed — is decided by the writer, i.e. `VOC-04`'s sync endpoint, not by the database. Sense-level identity, when it comes, is an additional column on `VocabularyItem`, not a rewrite.

**Amended 22 September 2026 — this was true of the *shared word*, and it stayed true. It was never supposed to also be true of the *learner's own saved row*, and V1 accidentally made it so.** `SavedVocabularyItem` originally keyed its own uniqueness off `(userId, vocabularyItemId)` — so two client-side items that both normalised to *nocturnal* would upsert onto the **same** learner row, silently discarding the second one's note, status and schedule. `VOC-08` documents the opposite invariant (`normalizedTerm` "must never be used to merge/collapse two rows"), and `VOC-04`'s divergence record (§2 there) is where the two positions were reconciled: `@duyminhluong02082004` decided `normalizedTerm`/`vocabularyItemId` is not an identity key for a learner's own row; `@itsmire` implemented it as option (c) from that record's costing.

The fix is `SavedVocabularyItem.clientItemId` (migration `20260922030000`): the caller's own identity for that row, unique per `(userId, clientItemId)`. A caller that omits it — every `BE-03` call before `VOC-04` — is backfilled with `vocabularyItemId`, which is the identity that row already had, so nothing about the shipped behaviour changes for it. `VocabularyItem.normalizedTerm` keeps its own unique index exactly as above; that was never the field in question, and it still does its real job — letting two different learners', or two different client items', encounters converge onto one shared word.

### 2.6 What hangs off what, per `VOC-03`'s invariants

| Invariant | Where it lands |
|---|---|
| 2 — a saved item is learner-owned | `SavedVocabularyItem.userId`, `@@unique([userId, clientItemId])` (§2.5 amendment; was `vocabularyItemId` in V1) |
| 3 — one saved item, many provenance records | `VocabularyProvenance[]` |
| 4 — each provenance has explicit skill ownership | `VocabularyProvenance.skill`, required |
| 5 / 8 — location payload stays skill-owned, Reading targets stay Reading-specific | `VocabularyProvenance.payload Json?` — `paragraphId`, offsets, `contextSentence` go here and nowhere else |
| 6 — review history belongs to the learner item, not a provenance | `VocabularyReviewLog.savedItemId`; the `VOC-02` schedule fields (`nextReviewAt`, `reviewIntervalDays`, counts) sit on `SavedVocabularyItem` |
| 7 — authored IDs are not database IDs | `entryId` is a nullable string with no FK |

### 2.7 IDs, timestamps, enums

- **`@default(uuid(7))`** — generated by the Prisma client in the API process, not by a Postgres default, which is what `PLAT-02` §3.1 requires so the choice survives the ORM being replaced. Verified: every id the model check creates has version nibble `7`.
- **`@db.Timestamptz(3)`** throughout, surfaced as ISO-8601 UTC per `PLAT-02` §4.2.
- **Enum values are `SCREAMING_SNAKE`** and identical to `apps/web/src/types/learning.types.ts` — so `"IN_PROGRESS"` is the same string in the browser, on the wire and in the database, and nothing is translated at the boundary. `apps/web`'s lowercase vocabulary literals (`"new"`, `"learning"`, `"quick_recall"`) are upper-cased here; the wire form is the upper one.
- **`VocabularySourceKind` has three values, not the two this record first gave it.** V1 had `TEACHER_LEXICON` and `MANUAL_SELECTION`, the two the Reading client had at the time. `VOC-08` then landed a third local kind, Quick Translate — `RD-22B` already writes `source: "QUICK_TRANSLATE"` on a passage selection — which meant a word saved that way had no faithful representation here at all: it could only be stored as a different provenance claim, silently, in the one field `VOC-03` invariant 4 says must be explicit. Added in `BE-03` (`20260918022229_add_quick_translate_source_kind`, one `ALTER TYPE … ADD VALUE`) while these tables still hold no learner data, rather than left for `VOC-04` to hit as a migration after real vocabulary has synced. It is **not** a flavour of `MANUAL_SELECTION`: whether the learner picked the word or tapped Quick Translate is the kind of distinction a provenance view is made of, and collapsing it is not reversible.

### 2.8 Referential behaviour

- Deleting a `User` **cascades** to attempts, responses, saved items, provenance and logs. `ACC-08` (account deletion) needs this to be one statement.
- Deleting a `VocabularyItem` is **restricted** while any learner still has it saved. Identity is shared; one learner's cleanup must not remove another learner's word.

### 2.9 The band estimate is stored, not derived

Added in `BE-03`: `Attempt.bandEstimate Float?`.

V1 had `score`/`maxScore` and stopped there, on the reasoning that a band is a function of them. It is — `apps/web`'s `getReadingBandEstimate(correct, total)` — but storing it is still right, for two reasons this record should have given the first time:

1. It is a number the learner **was shown**, on the attempt review page and in the history panel. If the conversion is ever revised, a finished attempt must keep showing the band they were given. Exactly the reason `AttemptResponse.correctAnswerSnapshot` is in this schema.
2. The eligibility rule is Reading-owned product logic: that function returns nothing unless the attempt is a full 36–42 question test, so a partial practice run legitimately has no band. Re-deriving server-side would fork the rule.

`Float` rather than `Decimal` because every value is a whole or half band and halves are binary-exact; the wire schema rejects anything that is not one.

---

## 3. What was verified

- **CI, no database:** `test/data-model.e2e-spec.ts` boots the real `AppModule` against an unreachable `DATABASE_URL` and asserts all seven model delegates exist on `PrismaService` and all nine enums carry exactly the values `apps/web` uses. 14 e2e tests pass (11 from `BE-01`, 3 here).
- **Live PostgreSQL:** `npm run db:model-check` — **18 checks** (16 as of V1) against the Compose database: UUIDv7 ids, role default, a Reading attempt with responses, submit clearing `draftState`, a Writing attempt as one `ESSAY` row, one saved word with provenance from two skills and a review log, the two uniqueness constraints refusing duplicates (`P2002`), restrict on a still-saved item (`P2003`), cascade on user delete, and the shared item surviving it. **Since the §2.5 amendment:** a second `clientItemId` on the same shared word is proved to land as its **own** row rather than merge — the exact scenario the amendment exists to prevent, checked against real Postgres rather than assumed from the schema. Fixtures deleted; tables empty afterwards.
- The migration applied cleanly to an empty database: 7 tables, 9 enum types, 11 indexes, 6 foreign keys.

One thing the first version of the model check got wrong is worth recording: it ran everything inside one transaction meant to roll back. PostgreSQL aborts a transaction at its first error, so the *second* deliberately-provoked constraint error surfaced as "transaction is aborted" instead of `P2002`, and the check failed for the wrong reason. Expected-error checks cannot share a transaction; the script now cleans up instead.

---

## 4. What is deliberately not here, and where it is

| Not in V1 | Task | Why not now |
|---|---|---|
| Password hash, sessions, tokens, email verification | `ACC-01`, `ACC-04`, `ACC-07` | `BE-02` owns the identity *record* and its `role`; auth owns credentials |
| `AttemptAnnotation` (highlights, notes, question-side targets) | `BE-05` | Backlog: *"does not immediately migrate every … annotation … field"* |
| `assistUsage` (Practice Assist credits) | `BE-05` | Same |
| UI preferences, dismissed prompts | `BE-05` | Same |
| Content revision strategy — what `contentVersion` holds, what happens when content changes under an attempt | `CNT-02` | Only the reserved column is here |
| Draft uniqueness and multi-device reconciliation | `BE-04` | §2.2 |
| Vocabulary sync endpoints, the normalisation function, the local→remote mapping | `VOC-04` | `VOC-03` names `VOC-04` as the task that turns the boundary into endpoints |
| Any endpoint at all | `BE-03` | This is the model; `BE-03` is the API on top of it |
| Sense-level vocabulary identity | deferred by `VOC-03` | §2.5 |
| Writing self-review notes, self-check ticks (`WRT-01` §9 decision 5) | `WRT-04` decides the local shape first | The reviewer's reading, recorded in `WRT-01`: *product intent, not a schema lock* |

---

## 5. Consequences for the next tasks

| Task | May now assume |
|---|---|
| `BE-03` | Seven models to expose. Bare-object / `{ items, nextCursor }` responses per `PLAT-02` §4; the error shape per §5 |
| `ACC-01` | `User` exists with `email @unique` and `role`. Add credential columns; do not rename these |
| `BE-04` | One `Attempt` record per draft, `draftState` as the skill-owned payload to reconcile |
| `VOC-04` | The tables in §2.6. Decide normalisation; write `VocabularyProvenance.payload` as an opaque Reading shape. **The identity conflict is resolved (§2.5 amendment)** — send `clientItemId` per saved item and two client rows that normalise alike stay two rows; omit it and it behaves exactly as `BE-03` shipped |
| `WRT-04` | A submission is `Attempt{skill: WRITING}` + `AttemptResponse{ESSAY}`; anything Writing-specific it needs beyond that is a `draftState`/response-level addition, not a new table |
| `CNT-02` | `contentVersion` is reserved on `Attempt` and `VocabularyProvenance`, nullable, unused |

---

## 6. Traceability

| Source | Contribution |
|---|---|
| `docs/architecture/plat-02-cross-client-api-contract.md` §3, §4.2 | UUIDv7 in the application layer; content references never keys; `contentVersion`; timestamps and enum casing |
| `docs/architecture/voc-03-cross-skill-vocabulary-architecture-decision.md` | The four-table vocabulary shape and all eight invariants |
| `docs/product/wrt-01-writing-mvp-specification.md` §7, §9 | Writing submission as an attempt; decision 5 read as intent, not lock |
| `docs/backlog/master-backlog.md` — `BE-02`, `BE-04`, `BE-05`, `CNT-02`, `ACC-01`, `ACC-08` | Scope line and where each exclusion goes |
| `apps/web/src/types/learning.types.ts`, `readingStudy.types.ts`, `apps/web/src/storage/**` | The local shapes this makes persistent |
| `apps/api` as `BE-01` left it | Prisma 7 client generator, `PrismaPg` adapter, lazy connection, the `db:check` pattern this extends |
