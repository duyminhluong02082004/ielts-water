# PLAT-02 — Cross-Client API Contract & ID Strategy

**Status:** Decided — conventions binding on every `/api/v1` endpoint
**Date:** 9 September 2026
**Scope:** Entity-ID strategy, request/response conventions, error shape, versioning mechanics, and what may live in the shared contracts package
**Implementation status:** No implementation approval is implied. This is a conventions note; no endpoint is authorised by it.
**Backlog task:** `PLAT-02` (P0)
**Inherits from:** `PLAT-01` (staged monorepo, versioned REST under `/api/v1`, `packages/contracts` at Stage 3, Web and Mobile as peer clients) and `VOC-03`/`DEC-006` (shared vocabulary identity, per-skill provenance, authored content IDs are not database IDs)

---

## 1. Purpose

`PLAT-01` decided *where* things live and *that* the API is versioned REST. It deliberately left the mechanics open. This note closes them, because `BE-01` is being built in parallel and every later backend task — `BE-02`, `BE-03`, `BE-04`, `ACC-01`, `VOC-04`, `RD-01`, `WRT-07` — otherwise invents its own answer.

Five questions, answered in §3–§7. Everything here is a convention, not code.

---

## 2. What already constrains this

Not open for re-decision here:

| Constraint | Source |
|---|---|
| Versioned REST under `/api/v1`; Web and Mobile are peer clients | `DEC-005`, `PLAT-01` |
| Wire contracts are Zod schemas in `packages/contracts`, created at Stage 3 | `PLAT-01` |
| `apps/api` is the authority for identity and authorization | `DEC-005`, `PLAT-01` |
| Authored content IDs are not assumed to become database IDs | `VOC-03` invariant 7 |
| Reading's location payload (paragraph/sentence/evidence) stays Reading-owned | `VOC-03` invariants 5 and 8 |
| PostgreSQL is the canonical system of record | `DEC-003` |

The existing frontend also sets de facto conventions worth keeping rather than fighting: `learning.types.ts` already models attempts with `id: string`, `userId`, camelCase fields, ISO-8601 timestamps via `toISOString()`, and `SCREAMING_SNAKE` enum literals (`"IN_PROGRESS"`, `"READING"`, `"EXAM"`). This note ratifies those rather than inventing a second style the client would have to translate.

---

## 3. Entity-ID strategy

### 3.1 Database identity

**Every persisted entity gets a server-assigned UUIDv7 primary key, exposed on the wire as an opaque string.**

- UUIDv7 because it is time-ordered — index locality without leaking a sequential count of learners, and sortable by creation without a second column.
- Generated in the application layer, not by a database default, so the choice survives the ORM being replaced (`DEC-003` records Prisma as a preference, not a decision).
- **Opaque to clients.** No client may parse, sort by, or infer meaning from an ID's contents. If a client needs ordering, the response carries an explicit timestamp field.
- Auto-increment integers are rejected: they leak volume, collide on merge from offline-created records, and make a future multi-writer setup painful.

### 3.2 Authored content IDs are references, never keys

This is `VOC-03` invariant 7 made operational, and it is the single easiest thing to get wrong.

The repository is full of IDs written by hand in lesson files:

```ts
testId: "kakapo-demo"                 // lesson slug
id: "lex-critically-endangered"       // Teacher Lexicon entry
id: 14                                // question id — a number, authored, unique only within its lesson
paragraphId: "p3"                     // authored, unique only within its passage
```

None of these may be a primary key, a foreign key, or a uniqueness constraint on its own. They are **content references**: fields that point at Git-authored content, carried alongside the real ID.

Two properties make this non-negotiable:

1. **They are editable.** `lex-cautious-optimism` and `lex-cautiously-optimistic` already coexist in the lesson data. One rename by whoever authors a lesson, and every learner record keyed on the old slug is orphaned.
2. **They are not globally unique.** Question `id: 14` means nothing without its lesson; `paragraphId: "p3"` means nothing without its passage.

**Rule:** a content reference is always stored as the tuple that actually identifies it, never as a bare slug.

```jsonc
{
  "id": "0192f3a4-...",              // real identity, server-assigned
  "contentRef": {
    "lessonId": "kakapo-demo",       // authored slug
    "entryId": "lex-critically-endangered"
  }
}
```

The frontend already does this correctly today — `vocabPackStorage` matches on `(lessonId, entryId)` rather than `entryId` alone, and the comment there says why. The backend inherits that pairing.

**Consequence for `BE-02`:** the "minimal content-reference field(s)" its scope reserves are this tuple. A content reference that no longer resolves to existing lesson content is a display concern, not a data-integrity failure — the learner's record survives, the reference is simply unresolvable, and the client renders it degraded rather than dropping it.

### 3.3 Offline-created records

Records exist locally today before any account does (`ielts-water:reading-study:*`, `ielts-water:reading-attempt-draft`), with client-invented IDs that are not UUIDs. Those local IDs are **not** promoted to server IDs.

- The server assigns the ID on create; the client stores the mapping.
- `POST` accepts an optional `Idempotency-Key` header (a client-generated UUIDv7). Repeating a request with the same key returns the original result instead of creating a duplicate — a flaky mobile network must not create two saved words.
- The local→remote reconciliation itself belongs to `BE-04` and `ACC-03`; this note only guarantees the create path is safe to retry.

---

## 4. Request/response conventions

### 4.1 Shape

**Single resource — the object, bare. No success envelope.**

```jsonc
GET /api/v1/vocabulary/0192f3a4-...
{ "id": "0192f3a4-...", "term": "nocturnal", "savedAt": "2026-09-09T10:00:00Z" }
```

**Collection — items plus a cursor.**

```jsonc
GET /api/v1/vocabulary?limit=50
{ "items": [ ... ], "nextCursor": "eyJpZCI6..." }
```

`nextCursor` is `null` on the last page. Cursor pagination, not `?page=`/`?offset=`: a learner saving a word mid-scroll must not cause offset pagination to skip or repeat rows, and cursors stay correct on mobile where a list is scrolled over minutes.

A success envelope is rejected because it adds a level of nesting to every read for metadata almost no endpoint needs. Errors are distinguished by HTTP status, not by inspecting the body (§5).

### 4.2 Field conventions

| Concern | Convention |
|---|---|
| Field names | `camelCase` — matches every existing type file |
| Enums | `SCREAMING_SNAKE` string literals — matches `SkillType`, `AttemptStatus`, `LearningMode` |
| Timestamps | ISO 8601, always UTC, always `Z`-suffixed: `"2026-09-09T10:00:00Z"` |
| Durations | Integer, unit in the field name — `timeSpentSeconds`, `responseTimeMs` (both already exist) |
| Absent values | Omit the field. Do not send `null` to mean "not set" |
| Booleans | Positive naming — `isCorrect`, not `notCorrect` |

`null` is reserved for "explicitly cleared" and appears only where a field is genuinely nullable, such as `nextCursor`.

### 4.3 Unknown fields

**Clients must ignore fields they do not recognise.** This is what makes §6's additive-change rule work: an older Mobile build must keep functioning when the server starts returning a new field. A client that validates strictly and rejects unknown keys turns every additive change into a breaking one.

Concretely: Zod schemas for **responses** are parsed non-strictly. Schemas for **requests** are strict on the server, which must reject unknown input rather than silently ignore it.

---

## 5. Error shape

One shape for every failing endpoint:

```jsonc
{
  "error": {
    "code": "VOCABULARY_ITEM_NOT_FOUND",
    "message": "No vocabulary item exists for the given id.",
    "details": { "id": "0192f3a4-..." }
  }
}
```

- **`code`** — `SCREAMING_SNAKE`, stable, part of the contract. This is what clients branch on. Changing or removing a code is a breaking change (§6).
- **`message`** — English, developer-facing, for logs and debugging. **Never rendered to a learner.** Learner-facing Vietnamese copy is owned by the client, because localisation policy is still deliberately deferred in the Product Architecture V1 record; a server that returns display copy would quietly settle that question.
- **`details`** — optional, structured, shape defined per code.

Validation failures use one code with a field map, so a form can mark the right inputs without parsing prose:

```jsonc
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Request body failed validation.",
    "details": { "fields": { "term": "REQUIRED", "savedAt": "INVALID_FORMAT" } }
  }
}
```

HTTP status carries the category (`400`, `401`, `403`, `404`, `409`, `422`, `429`, `5xx`); `code` carries the specific cause. Both are required — status alone is too coarse to branch on, `code` alone forces clients to read a body to learn that a request failed.

Unhandled server faults return `INTERNAL_ERROR` with no `details`. Internal exception text, stack traces and SQL never reach a client.

---

## 6. Versioning mechanics

`/api/v1` is fixed by `PLAT-01`. What it means in practice:

### 6.1 Additive, therefore allowed inside `v1`

- Adding an optional field to a response (safe because of §4.3)
- Adding an optional request field or query parameter
- Adding a new endpoint
- Adding a new member to an enum **only where the contract has already told clients how to handle an unknown member** — otherwise it is breaking

### 6.2 Breaking, therefore requires `v2`

- Removing or renaming a response field
- Changing a field's type or format
- Making an optional request field required
- Removing an error `code`, or changing what an existing one means
- Changing the meaning of an existing field without changing its name — the most dangerous kind, because nothing fails loudly

### 6.3 Living with two versions

Mobile is the reason this section exists: a native app on a learner's phone does not update when the server does, and `MOB-02` exists to check this holds.

- `v1` and `v2` run side by side. `v2` is a new route namespace, not a redeploy of `v1`.
- **`v1` is supported for at least 6 months after `v2` ships**, and is not removed while telemetry still shows real traffic on it.
- A deprecated version returns a `Deprecation` response header so clients can surface an upgrade prompt before anything breaks.
- Until a native client exists, there is exactly one client and this window costs nothing to honour. It is written down now precisely because it is cheap now and expensive to retrofit later.

---

## 7. What may live in `packages/contracts`

Created at `PLAT-01` Stage 3, when the first endpoint a client actually calls exists. Not before — a package with one consumer fixes an interface before anyone knows what it should be.

**Admission rule, restated from `PLAT-01`:**

> A type belongs in `packages/contracts` only if it crosses the network boundary.

### 7.1 In

- Request and response schemas for `/api/v1` endpoints
- The error shape and the error-code union (§5)
- Enums that appear on the wire — `SkillType`, `AttemptStatus`, `LearningMode`, `AttemptResponseType`
- The `contentRef` tuple shape (§3.2)

Zod is the single source of truth: `apps/api` derives DTOs and validation from these schemas, `apps/web` derives its client types from the same ones. Neither side hand-writes a second definition.

### 7.2 Out

- Anything React, DOM, or CSS-module shaped
- Local-storage shapes, including the `ielts-water:*` keys and their record types
- Reading's location payload — `paragraphId`, `startOffset`, `endOffset`, evidence ids. `VOC-03` invariants 5 and 8 keep these skill-owned. They may still travel *inside* a provenance payload, but as a Reading-owned shape, not as a generalised universal span type
- Types that merely happen to be needed by two files in `apps/web`

### 7.3 The concrete test case

`ManualLexiconSelection` today holds `lessonId`, `passageNumber`, `paragraphId`, `selectedText`, `contextSentence`, `note`, `startOffset`, `endOffset`. It is tempting to move the whole type into the shared package when `VOC-04` arrives. It must not be moved wholesale:

- `selectedText`, `contextSentence`, `note` and the content reference cross the boundary — the learner's saved word must sync across devices.
- `paragraphId`, `startOffset`, `endOffset` exist to paint a highlight in a browser over Git-authored passage text. They travel as an opaque Reading-owned provenance payload, and no non-Reading consumer may be written against their internal shape.

`VOC-04` performs that split. This note only fixes that a split is required and which side of the line each half falls on.

---

## 8. What this does not decide

- Auth transport — cookie vs. header, token lifetime, refresh strategy. `ACC-01`, reviewed by `MOB-02`.
- Any actual endpoint, route or resource naming. `BE-03`.
- The database schema and table design. `BE-02`.
- Rate limiting, caching headers, ETags. Revisit when there is measured traffic.
- Real-time transport (websockets, SSE). No task requires it.
- The local→backend migration algorithm. `BE-04`.
- Whether responses are localised at all — deliberately left with the client (§5).

---

## 9. Consequences for downstream tasks

| Task | What it may now assume |
|---|---|
| `BE-01` | Conventions are fixed before the first controller. Do not invent an ID format, response envelope or error shape while standing up the stack |
| `BE-02` | UUIDv7 primary keys; the reserved content-reference field is the `contentRef` tuple, never a bare authored slug |
| `BE-03` | Bare objects for single resources, `{ items, nextCursor }` for collections, the §5 error shape, `Idempotency-Key` honoured on `POST` |
| `BE-04` | Local IDs are not promoted; the client owns the local→remote mapping; retries are safe by idempotency key |
| `ACC-01` | Identity is server-assigned UUIDv7. Auth transport remains its own decision |
| `VOC-04` | Performs the `ManualLexiconSelection` split of §7.3; `contentRef` is `(lessonId, entryId)` |
| `RD-01`, `WRT-07` | Same conventions; `LearningAttempt` already matches the field style, so migration is a persistence change, not a reshape |
| `MOB-02` | Checks §4.3 and §6.3 actually hold — unknown-field tolerance and the deprecation window are the two things a native client depends on |

---

## 10. Traceability

| Source | Contribution |
|---|---|
| `PLAT-01` (`docs/architecture/plat-01-repository-runtime-topology-decision.md`) | `/api/v1`, `packages/contracts` at Stage 3, peer clients, the admission rule this note extends |
| `VOC-03` / `DEC-006` (`docs/architecture/voc-03-cross-skill-vocabulary-architecture-decision.md`) | Invariant 7 (authored IDs ≠ database IDs) drives §3.2; invariants 5 and 8 drive §7.2–§7.3 |
| `DEC-003`, `DEC-004`, `DEC-005` | PostgreSQL, NestJS, versioned REST with shared Zod contracts |
| `apps/web/src/types/learning.types.ts` | Existing camelCase / ISO-8601 / `SCREAMING_SNAKE` conventions, ratified rather than replaced |
| `apps/web/src/storage/reading-study/vocabPackStorage.ts` | Existing `(lessonId, entryId)` matching, generalised into `contentRef` |
| `docs/product/product-architecture-v1-decision-record.md` | Deferred localisation policy, which §5 protects |
