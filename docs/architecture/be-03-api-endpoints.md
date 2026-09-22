# BE-03 — CRUD/API Endpoints for Core Domains

**Status:** Delivered — the shared contract layer, vocabulary (pass 1) and attempts (pass 2)
**Date:** 16 September 2026, attempts added 18 September 2026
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

**Amended 22 September 2026 — "the same id" above was true for the *shared word*, and it is still true. It is a stronger claim than this endpoint should have made about the *caller's own saved row*.** `POST /vocabulary` now takes an optional `clientItemId`: the caller's own identity for that row. Send one, and a second client-side item that happens to normalise to the same text is **not** collapsed onto the first — it lands as its own row, which is `VOC-08`'s invariant and `VOC-04`'s decision (`docs/architecture/voc-04-client-server-vocabulary-divergences.md` §2). Omit it, as every call before `VOC-04` did, and the behaviour above is exactly unchanged.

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

## 6. Attempts — the second domain

`/api/v1/attempts`, for every skill. `BE-02` §2.1 already decided the shape these work on — one `Attempt` table discriminated by `skill`, per-skill state in two opaque JSON columns — so this pass is endpoints, not modelling.

| | | |
|---|---|---|
| `POST` | `/attempts` | Start an attempt (i.e. create the draft) |
| `GET` | `/attempts` | History, `?limit&cursor&skill&status` |
| `GET` | `/attempts/:id` | One attempt with its answers |
| `PATCH` | `/attempts/:id` | Autosave `draftState`, or abandon |
| `POST` | `/attempts/:id/submit` | Answers + status + score, draft cleared |

### 6.1 There is no `/drafts` route, and `POST /attempts` does not resume

`BE-02` §2.2: a draft **is** an attempt with `status = IN_PROGRESS`. So a draft is not a separate resource and does not get separate routes.

`POST /attempts` therefore always creates. It does **not** look for an existing `IN_PROGRESS` attempt to resume, and that is deliberate: `BE-02` §2.2 left draft uniqueness to `BE-04`, because `apps/web` keys Reading drafts on `(lessonId, attemptMode, scopeId)` and Writing drafts on `promptId`, and which of those the server should enforce — and what happens when the same draft exists on two devices — is precisely `BE-04`'s question. A find-or-create here would answer it with a guess, and a wrong guess silently merges two devices' work. `api:check` asserts the current behaviour so that adding find-or-create later is a visible change rather than a quiet one.

### 6.2 Submitting twice is not an error

A second submit returns the attempt exactly as the first left it, and does not touch its answers.

This is the case `PLAT-02` §3.3 had in mind when it required an `Idempotency-Key` on `POST`: the connection drops *after* the server commits, and the client retries. Answering `409` there would show a learner "submit failed" over work that is safely saved, and re-running the write would duplicate every answer. Because the attempt id is already in the URL, this route is idempotent without a key — the id *is* the idempotency key.

A second submit carrying *different* answers also gets the first result back, unchanged. An attempt is final once submitted; the product has no resubmit anywhere, and inventing one here would be a product decision smuggled in as an implementation detail.

Submitting an `ABANDONED` attempt is the one refusal: `409 ATTEMPT_NOT_IN_PROGRESS`.

### 6.3 An autosave that arrives after the submit is a conflict, not a silent no-op

`PATCH` refuses anything that is no longer `IN_PROGRESS`, with `409 ATTEMPT_NOT_IN_PROGRESS`. Accepting it would let `draftState` reappear on a submitted attempt, contradicting `BE-02` §2.2 ("cleared on submit") — and a late autosave racing a submit is an ordinary sequence on a bad connection, not a hypothetical.

`409`, not `404`: the attempt exists and the caller may read it, so answering "not found" would send them hunting for the wrong bug. This is the one place the 404-for-ownership rule in §2.2 does not apply, because nothing about another learner's data is being revealed.

`PATCH` also accepts `status: "ABANDONED"` and **only** that. An attempt becomes `SUBMITTED` through the submit route or not at all — otherwise there would be a way to finish an attempt with no answers attached.

### 6.4 The band the learner was shown is stored, not recomputed

One `BE-02` amendment, for the same reason as §4.3's enum: `Attempt.bandEstimate` (migration `20260918024123`).

`apps/web` computes it in `getReadingBandEstimate(correct, total)` and renders it on the attempt review page and in the history panel. It is derivable from `score`/`maxScore` *today*, so the server could recompute it — but it should not:

- It is a number the learner **was shown**. If the conversion is ever revised, a finished attempt must keep showing the band they were given. This is the same reason `AttemptResponse.correctAnswerSnapshot` exists and the same reason §4.2 records the client's review schedule instead of re-deriving it.
- The eligibility rule is Reading-owned product logic — `getReadingBandEstimate` returns nothing unless the attempt is a full 36–42 question test, so a partial practice run legitimately has no band. Re-deriving server-side would fork that rule into a second place.

Validated as a whole or half band on the 0–9 scale rather than accepted as any float: a band of 6.3 is not a band, and a learner shown one would be looking at a bug with no other symptom.

### 6.5 Two client fields that have nowhere to go, and what to do about each

Comparing `LearningAttempt` in `apps/web` against what these endpoints accept turned up two fields with no server counterpart. They are not the same kind of problem.

**`annotations` — a real gap, and it is `BE-05`'s to close.** `AttemptAnnotation` was excluded from `BE-02` on the backlog's own wording ("does not immediately migrate every … annotation … field"), which was a fair scoping call for the model. But `apps/web` renders `attempt.annotations` on the **submitted** attempt review page, in four places including a list of them. So an attempt submitted through this API keeps no highlights or notes: they live in `draftState` while the attempt is in progress and `draftState` is cleared on submit.

Nothing here silently drops them — `POST /attempts/:id/submit` has no `annotations` field at all, so a client cannot send them and believe they were saved. But it does mean **`RD-01` needs `BE-05`, not just `BE-03`**, or it must keep annotations local. That is a backlog sequencing consequence worth raising rather than a defect to patch inside this task.

**`examType` — not a gap.** `ExamType` is `"IELTS"` and nothing else. A required field with exactly one possible value carries no information, so there is nothing for a column to remember; the client can supply it on read. If a second exam type is ever added it becomes real data and gets a column then, which is an additive change. Recorded here so its absence reads as a decision rather than an oversight.

### 6.6 What was verified for attempts

**In CI, no database** — `test/attempts.e2e-spec.ts`, 18 tests. Whole API suite: **83 tests, 6 files.** The seam again first: all five routes `401` with the envelope when no user resolves, and the stub records that the service was never called. Then the request contract — `contentRef` required as a tuple (a bare `lessonId` is rejected, so there is only one spelling on the wire), `draftState` bounded, `status: "SUBMITTED"` refused on `PATCH`, clearing the draft distinguished from leaving it alone, a band that is not a half-band refused, `score > maxScore` refused, an `ESSAY` answer with no `questionId` accepted (`WRT-01` §7), and submit answering `200` rather than `201`.

**Against real PostgreSQL over real HTTP** — `npm run api:check`, now **58 checks** with two learners. The attempt half covers: start with a draft; a second start creating a separate attempt; autosave replacing the draft; learner B reading, autosaving and submitting A's attempt all `404` with A's attempt untouched; `submittedAt` before `startedAt` rejected; submit storing all three answers in order, clearing the draft and keeping the band; **submitting again returning the same attempt with the answer rows still counted at three in the database**; a late autosave `409`; an abandoned attempt refusing submit; a Writing attempt submitting as one `ESSAY` row with a null `questionId`; the `skill` and `status` filters; and the cursor paging through with no row repeated or skipped. Fixtures deleted — `Attempt`, `AttemptResponse`, `User` and `VocabularyItem` all verified empty afterwards.

Two defects the tests caught, both in code that pass 1 had already shipped:

1. **`@Post` defaults to `201`.** §6.2's comment claimed submit answers `200`; the route answered `201` until the test that asserted the claim failed. The comment was right and the code was not.
2. **`ZodBodyPipe` reported a missing enum field as `INVALID`, not `REQUIRED`.** Zod reports a missing `z.enum()` member as `invalid_value` rather than `invalid_type` — `undefined` simply is not one of the allowed values — so a client with no `skill` was told to go and inspect a value they had never sent. This affected pass 1's vocabulary endpoints too, where `skill`, `sourceKind` and `status` are all enums.

   The fix took two goes, and the reason is worth recording: **Zod does not populate `issue.input` on any of these issues**, so `input === undefined` is identically true for a field that was sent and one that was not. Testing it reported an over-size `draftState` as `REQUIRED` — "you did not send it" about something sent and too big — which the next test along caught. Absence can only be established by walking `issue.path` into the request value and looking, which is what the pipe now does. A present value of the wrong type (`skill: 123`) is now `INVALID`, as it always should have been.

---

## 7. Still deliberately out

Unchanged from `BE-02`'s list: annotations and assist detail (`BE-05`, and see §6.5), draft uniqueness and local→remote reconciliation (`BE-04`), the content revision strategy (`CNT-02`), and anything `apps/web` must change to use these (`VOC-04`, `WRT-07`, `RD-01`).

Also out: role gates beyond "is this request attributable" (`ACC-09`), rate limiting and caching (`PLAT-02` left both undecided), and `responseTimeMs` on a vocabulary review — a column nobody writes yet, noted in the `VOC-04` divergence record.

---

## 8. For the other lane

**`ACC-01`** — the only change needed is in `AuthModule`: bind your provider to `AUTHENTICATED_USER_PROVIDER` and delete `dev-header-user.provider.ts`. The interface is one method. If `AuthenticatedUser` needs more than `{ id, role }`, widen it there and nothing else breaks. Tell me early if any endpoint needs a role gate before `ACC-09` and I will leave the hook.

**`RD-22B`'s Web→API seam** — `getApiBaseUrl()` is still the right shape and `BE-03` adds nothing to `apps/web` yet. When `VOC-04` wires the browser to these endpoints it will need one more thing the seam does not have: credentials on the request, once `ACC-01` defines the transport. That is a `VOC-04`/`ACC-01` conversation, not a change to make now.

---

## 9. Traceability

| Source | Contribution |
|---|---|
| `docs/architecture/plat-02-cross-client-api-contract.md` | Every convention here — §3 ids, §4 wire shape and cursor, §5 error envelope and field map, §4.3 strict requests |
| `docs/architecture/be-02-core-data-model.md` | The models; §2.5's "normalisation is the writer's job" is §4.1 here |
| `docs/architecture/voc-03-cross-skill-vocabulary-architecture-decision.md` | Invariant 3 (§4.1), invariant 6 (review log placement), invariants 5 and 8 (opaque payload) |
| `apps/api/src/quick-translate/*`, `common/filters/http-exception.filter.ts` (`RD-22A`) | The validation pattern generalised in §3.1, and the error filter reused unchanged |
| `apps/web/src/lib/vocabulary/reviewScheduler.ts` (`VOC-02`) | The scheduler §4.2 keeps client-side |
