# BE-03 — CRUD/API Endpoints for Core Domains

**Status:** In progress — the shared contract layer and the vocabulary domain are delivered; attempts follow
**Date:** 16 September 2026
**Scope:** The first real `/api/v1` endpoints over `BE-02`'s models, and the conventions every later endpoint reuses
**Backlog task:** `BE-03` (P1) — unblocks `VOC-04`, `BE-04`, `WRT-07`, `RD-01`
**Implements:** `PLAT-02` (all of it, for the first time), `VOC-03`/`DEC-006`, `BE-02`

---

## 1. Why this document exists

`BE-03`'s backlog cell had **no scope statement at all** — just a title. So this records what it means, what it delivers in which order, and the one decision it could not make alone.

`BE-03` is where `PLAT-02` stops being a document. Everything it fixed on paper — UUIDv7 ids, bare objects, `{ items, nextCursor }`, the error envelope, the field map, strict requests — gets its first real implementation here, and every later endpoint copies whatever shape this sets. That is why the shared layer came before any domain.

---

## 2. The one decision this could not make alone: identity

Every core-domain endpoint operates on **one learner's own rows**. `ACC-01` — register, login, session — is being built in parallel by the other project member. So `BE-03` had a choice between waiting, guessing, or defining the boundary.

**It defines the boundary.** `src/auth/current-user.ts` declares:

- `AuthenticatedUserProvider` — an interface with one method, `resolve(request) → AuthenticatedUser | null`
- `AuthenticatedUserGuard` — 401 `UNAUTHENTICATED` whenever the provider yields nothing
- `@CurrentUser()` — hands a controller the resolved `{ id, role }`

`ACC-01` replaces exactly one binding in `AuthModule`. No controller, service or test changes.

### 2.1 Why this is safe to ship before auth exists

Three properties, each asserted by a test rather than argued:

1. **No anonymous path.** Every route is behind the guard; a request the provider cannot attribute never reaches a service. Asserted for all six routes.
2. **No caller-supplied identity.** There is no `userId` parameter anywhere, and request schemas are strict, so adding one as a stray field is a 400. Ownership is enforced by *scoping the query*, never by trusting the request.
3. **The placeholder cannot reach production.** `DevHeaderUserProvider` reads a user id from the `x-dev-user-id` header — no credential, no proof of anything — and its constructor **throws when `NODE_ENV=production`**. A production process that still has it bound fails at bootstrap. Failing to start is correct; the alternative is a silent, total authorization hole.

### 2.2 Ownership failures are 404, not 403

Learner B asking for learner A's saved word gets `404 VOCABULARY_ITEM_NOT_FOUND` — byte-identical to asking for an id that does not exist. A 403 would confirm the row exists and belongs to someone else, which is information the caller has no right to. `ACC-09` layers role checks on top; resource ownership is already enforced here.

---

## 3. The shared layer

Three pieces every later endpoint reuses, each added because the alternative was copying it per controller.

### 3.1 `ZodBodyPipe` — `common/validation/`

`RD-22A` established the right pattern inline in `QuickTranslateController`: `safeParse`, then throw `BadRequestException({ code: "VALIDATION_FAILED", details: { fields } })`, which `HttpExceptionFilter` already forwards verbatim. Repeated per endpoint that is fifteen lines and fifteen chances to drift.

The field-error tokens are **deliberately identical** to `RD-22A`'s — `REQUIRED` / `TOO_LONG` / `UNKNOWN_FIELD` / `INVALID` — so a client branches on the same vocabulary whichever endpoint answered.

One deliberate difference, and it was found by a test rather than by reading: Zod reports an unrecognized key with an **empty `path`** and the names in `issue.keys`. The obvious `path.join(".")` therefore collapses `{ surprise: true, alsoWrong: 1 }` into a single nameless `_root` entry — which defeats the entire point of a field map, `PLAT-02` §5's *"a form can mark the right inputs without parsing prose"*. Unrecognized keys are now reported under their own names.

> **Follow-up for the other lane:** `quick-translate.schema.ts` has its own `toValidationFieldErrors` with the same `_root` collapse. Two implementations of one wire contract is exactly the drift `PLAT-02` warns about. Not changed here — it is `RD-22`'s file and this is `BE-03`'s PR — but they should converge on the shared one.

### 3.2 Cursor pagination — `common/http/pagination.ts`

`PLAT-02` §4.1 chose cursor over offset because *"a learner saving a word mid-scroll must not cause offset pagination to skip or repeat rows"*. Implemented as keyset pagination on `(savedAt desc, id desc)`.

The id tiebreak is not decoration: bulk-saving a lesson's Teacher Lexicon produces many rows sharing a timestamp to the millisecond, and a cursor carrying only the timestamp would skip or repeat across that boundary. The cursor is base64url over `{ id, sortValue }` and opaque to clients; a cursor the endpoint did not issue is `400 INVALID_CURSOR`, never a silent reset to page one — which to a learner would look like the list had jumped.

Fetching `limit + 1` rows is how the endpoint knows a next page exists without a second count query.

### 3.3 Response conventions

Bare object for a single resource, `{ items, nextCursor }` for a collection, `201` on create, `204` with no body on delete. Timestamps serialised explicitly as ISO-8601 UTC strings rather than left to whatever a serialiser does with a `Date`.

---

## 4. Vocabulary — the first domain

`/api/v1/vocabulary`. Chosen first because `VOC-04` is blocked on it, because it is self-contained, and because it exercises every part of the shared layer — create, list with filters and cursor, read, update, delete, and a sub-resource.

| | | |
|---|---|---|
| `POST` | `/vocabulary` | Save a word |
| `GET` | `/vocabulary` | List, `?limit&cursor&status&dueOnly` |
| `GET` | `/vocabulary/:id` | Read one |
| `PATCH` | `/vocabulary/:id` | Status, note, difficulty |
| `DELETE` | `/vocabulary/:id` | Unsave |
| `POST` | `/vocabulary/:id/reviews` | Record one review |

### 4.1 Saving the same word twice is not an error

`VOC-03` invariant 3: one saved item may have several provenance records — *"first seen in a Reading lesson, later encountered in Writing"*. So `POST /vocabulary` for a word the learner already has **adds a provenance record and returns the same id**. It does not create a duplicate, and it does not reset their status, note or review schedule. A second encounter is new evidence, not a fresh start.

Identity is the normalised surface form (`BE-02` §2.5), normalised by the writer as that record said it would be: lowercase, trimmed, inner whitespace collapsed. `"  NOCTURNAL  "` and `"nocturnal"` are one item.

### 4.2 The review schedule is computed by the client

`POST /vocabulary/:id/reviews` takes the grade **and the schedule it produced**. The server records; it does not re-derive.

`VOC-02`'s `reviewScheduler.ts` is already a pure SM-2-lite function, and it is the one the learner sees interval labels from on the grade buttons. Reimplementing it server-side would fork the algorithm — and a learner told "1 day" who then gets scheduled for 3 would be looking at a bug with no obvious cause. When `VOC-04` syncs, one scheduler stays authoritative.

### 4.3 A third source kind, added while this was still in review

`BE-02` gave `VocabularySourceKind` two values, `TEACHER_LEXICON` and `MANUAL_SELECTION`, because those were the two the Reading client had. `VOC-08` then landed on `main` and classifies **three** kinds locally — the third being Quick Translate, which `RD-22B` already writes as `source: "QUICK_TRANSLATE"` on a passage selection.

That mattered more than a missing enum value usually does: a word the learner saved from Quick Translate had **no faithful server-side representation at all**. It could only be stored as `MANUAL_SELECTION`, which is a different provenance claim — and the loss would happen silently, on the learner's first sync, in the one field `VOC-03` invariant 4 says must be explicit.

So the enum grew here rather than in `VOC-04`: migration `20260918022229_add_quick_translate_source_kind`, one `ALTER TYPE … ADD VALUE`, applied while these tables hold no learner data. Widening the same enum after `VOC-04` has synced real vocabulary is the same change at a much worse time.

The value is **not** a flavour of `MANUAL_SELECTION`. Whether the learner picked a word themselves or tapped Quick Translate is exactly the kind of distinction a "where did my words come from" view is made of, and once collapsed it cannot be recovered.

---

## 5. What was verified

**In CI, no database** — `test/vocabulary.e2e-spec.ts`, 17 tests. The service is stubbed so these run anywhere; they assert the contract, not the data. The seam tests matter most: all six routes return `401` with the envelope when no user resolves, and the stub records that the service was *never called*. Plus strict-request rejection with a named field map, nested path naming, `204` on delete, bare object vs `{ items, nextCursor }`, `?page=` / `?offset=` / `limit=101` all rejected, and all three source kinds accepted. `BE-02`'s enum-parity test asserts the exact three values, so a future silent narrowing fails there too.

Whole API suite: **57 tests, 5 files.** `BE-01`'s 11, `BE-02`'s 3, `RD-22`'s 26, these 17.

**Against real PostgreSQL over real HTTP** — `npm run api:check`, 29 checks. Two learners are created so isolation is tested rather than assumed:

- no header → 401; a header naming a non-existent user → 401, **and no user is created** by the attempt
- save → 201 with provenance; saving again → same id, second provenance, status and note untouched; a differently-cased padded term → same item; a `QUICK_TRANSLATE` encounter round-trips **as its own kind**, alongside the `TEACHER_LEXICON` one, not collapsed into it
- learner B reading, writing and deleting A's item → 404 each, A's item untouched, B's list empty
- review → 201, `reviewCount` incremented, client schedule applied, exactly one log row
- `dueOnly` and `status` filters; `limit=2` → cursor → remaining item, **no row repeated or skipped** across the boundary; a foreign cursor → `400 INVALID_CURSOR`
- delete → 204, item gone, **shared `VocabularyItem` survives**

Fixtures deleted; the run leaves no rows. `tsc` clean, lint ratchet clean (`apps/api` holds its 0 baseline).

One real defect was caught by writing the tests first rather than after: `AuthModule` did not import `PrismaModule`, so `DevHeaderUserProvider` could not resolve `PrismaService` and **the entire `AppModule` failed to compile** — all 14 pre-existing tests went red before any of mine ran. A suite that only covered new code would have reported this as "my feature is broken"; the existing suite said "you broke the app", which is the more useful sentence.

---

## 6. Still to do in BE-03

Attempts, in a second pass:

| | |
|---|---|
| `POST /attempts` | start (draft) |
| `PATCH /attempts/:id` | autosave `draftState` |
| `POST /attempts/:id/submit` | responses + status + score |
| `GET /attempts` | history, cursor-paged, `?skill` |
| `GET /attempts/:id` | one attempt with responses |

Deliberately still out, unchanged from `BE-02`'s list: annotations and assist detail (`BE-05`), draft uniqueness and local→remote reconciliation (`BE-04`), the content revision strategy (`CNT-02`), and anything `apps/web` must change to use these (`VOC-04`, `WRT-07`, `RD-01`).

---

## 7. For the other lane

**`ACC-01`** — the only change needed is in `AuthModule`: bind your provider to `AUTHENTICATED_USER_PROVIDER` and delete `dev-header-user.provider.ts`. The interface is one method. If `AuthenticatedUser` needs more than `{ id, role }`, widen it there and nothing else breaks. Tell me early if any endpoint needs a role gate before `ACC-09` and I will leave the hook.

**`RD-22B`'s Web→API seam** — `getApiBaseUrl()` is still the right shape and `BE-03` adds nothing to `apps/web` yet. When `VOC-04` wires the browser to these endpoints it will need one more thing the seam does not have: credentials on the request, once `ACC-01` defines the transport. That is a `VOC-04`/`ACC-01` conversation, not a change to make now.

---

## 8. Traceability

| Source | Contribution |
|---|---|
| `docs/architecture/plat-02-cross-client-api-contract.md` | Every convention here — §3 ids, §4 wire shape and cursor, §5 error envelope and field map, §4.3 strict requests |
| `docs/architecture/be-02-core-data-model.md` | The models; §2.5's "normalisation is the writer's job" is §4.1 here |
| `docs/architecture/voc-03-cross-skill-vocabulary-architecture-decision.md` | Invariant 3 (§4.1), invariant 6 (review log placement), invariants 5 and 8 (opaque payload) |
| `apps/api/src/quick-translate/*`, `common/filters/http-exception.filter.ts` (`RD-22A`) | The validation pattern generalised in §3.1, and the error filter reused unchanged |
| `apps/web/src/lib/vocabulary/reviewScheduler.ts` (`VOC-02`) | The scheduler §4.2 keeps client-side |
