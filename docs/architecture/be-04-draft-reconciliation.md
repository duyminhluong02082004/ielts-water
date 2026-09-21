# BE-04 — Draft Uniqueness and Local→Remote Reconciliation

**Status:** Delivered (server side). The client half belongs to `RD-01`, `WRT-07` and `ACC-03`
**Date:** 21 September 2026
**Scope:** The two questions `BE-02` §2.2 and `BE-03` §6.1 deliberately refused to answer — what makes a draft unique, and what happens when the same draft exists twice
**Where:** `apps/api/prisma/schema.prisma`, migration `20260921060000_be_04_client_ref_and_draft_version`, `src/attempts/**`
**Backlog task:** `BE-04` (P1) — feeds `ACC-03`, needed by `RD-01` and `WRT-07`

---

## 1. The question, and why it was left open twice

`BE-02` §2.2 declined to put a uniqueness constraint on drafts, and `BE-03` §6.1 declined to make `POST /attempts` resume an existing one. Both gave the same reason:

> `apps/web` keys Reading drafts on `(lessonId, attemptMode, scopeId)` and Writing drafts on `promptId` — which of those the server should enforce is exactly `BE-04`'s question, and a find-or-create here would answer it with a guess.

The guess would have been costly in a specific way: enforce the Reading key and a Writing draft either collides or is exempt; enforce the Writing key and Reading loses its scope distinction. And the moment the server knows what a draft key is made of, it knows something skill-specific — which is precisely what `BE-02` §2.1 kept out of this schema by making `scopeConfig` and `draftState` opaque.

---

## 2. The answer: invert it

**The client computes its own draft key. The server enforces that it is unique per learner, without knowing what is in it.**

```prisma
clientRef String?
@@unique([userId, clientRef])
```

Reading sends `reading:kakapo-demo:PRACTICE:scope-7`; Writing sends `writing:wrt-t2-opinion-…`. The server stores an opaque string. Neither side has to know the other's business, and adding Listening later needs no migration.

Three properties that made this the right shape rather than merely a workable one:

- **It is a reference, never a key.** `PLAT-02` §3.1 says local ids are not promoted; `clientRef` is not the primary key, is not returned as one, and nothing joins on it.
- **It is optional, so nothing breaks.** Without it, `POST /attempts` behaves exactly as `BE-03` shipped it — every call creates. `api:check` asserts that too, so the old behaviour cannot rot while nobody is looking. Postgres treats `NULL`s as distinct in a unique index, so attempts with no `clientRef` are exempt for free rather than by a partial-index clause someone has to remember.
- **It doubles as idempotency for `ACC-03`.** Attaching local data is replayable: a second attach with the same `clientRef` resolves to the row the first one made. That is the whole mechanism `ACC-03` needs from the server — see §5.

### 2.1 The constraint is the guard, not the lookup

`start()` reads before it creates, but the read is an optimisation, not the control. Two devices attaching at once both pass it. The unique constraint is what actually decides, and **losing that race is not an error** — the row the winner created is the row both callers wanted, so `P2002` is caught and resolved to it.

`api:check` fires two starts concurrently with one `clientRef` and asserts one row and no error, because a read-then-create that is only ever tested sequentially has never been shown to handle the case it exists for.

### 2.2 A repeat start returns the existing attempt *untouched*

It does not merge, refresh or reset. A second start is a retry or a second device opening the same draft, and in neither case did the caller mean to discard what is there. **Autosave is how a draft changes; starting is not.**

---

## 3. Two devices: refuse, do not overwrite

`draftVersion` increments on every autosave. `PATCH /attempts/:id` may state the version it last saw:

- it matches → the write lands, the version moves
- it does not → `409 DRAFT_VERSION_CONFLICT`, **and nothing is written**

Last-writer-wins was the obvious alternative and it is wrong here: a learner with the same essay open on a laptop and a phone would have one silently overwrite the other, and the loss is invisible — no error, no warning, just missing paragraphs on the next open.

**The refusal carries the current attempt in `details`.** A bare `409` would leave the client with nothing to show the learner, and the only thing it could do is pick one silently — which is the behaviour being avoided. The server refuses; the human decides.

`expectedDraftVersion` is optional for the same reason `clientRef` is: a client with no concurrency story is better off saving than failing, and `BE-03`'s existing callers predate the field. The tests pin `0` specifically, because `if (expectedDraftVersion)` would skip the check for a brand-new draft — and a brand-new draft is the one most likely to be open in two places at once.

---

## 4. What this does *not* do

**It does not reconcile content.** If two devices have genuinely diverged, this task detects it and hands the decision back. Choosing between two versions of an essay is a product question with a screen attached, and it belongs to `RD-01`/`WRT-07` where that screen exists.

**It does not touch vocabulary.** `ACC-03` says "local attempts/vocab", but vocabulary's reconciliation runs through `VOC-04`, which is itself waiting on a decision recorded in `voc-04-client-server-vocabulary-divergences.md` §2 — whether `normalizedTerm` stays an identity key. Building vocabulary attach before that is settled would build it on the half of the schema that is about to change.

**It does not add an attach endpoint.** `ACC-03` needs no new route: attaching is just the existing `POST /attempts` with a `clientRef`, replayed safely. A dedicated bulk-attach endpoint would be a second way to do the same thing, and `PLAT-02` §7 already argues against two spellings of one operation.

---

## 5. What `ACC-03` can now build

A learner with local drafts signs up. The client, for each local draft:

1. `POST /attempts` with the local draft key as `clientRef`
2. keep the returned `id` and `draftVersion` alongside the local record
3. autosave from then on with `expectedDraftVersion`

Every step is replayable. If the attach fails halfway — connection dropped, tab closed — running it again produces the same rows rather than a second set, which is what makes "offer to attach" a safe offer rather than a one-shot gamble.

---

## 6. What was verified

**In CI, no database** — 5 new tests in `attempts.e2e-spec.ts`; suite **120 across 8 files**. `clientRef` passed through; a whitespace-only `clientRef` rejected rather than silently becoming absent (`""` and "not provided" must not mean the same thing to the server and different things to the client); `expectedDraftVersion` passed through, accepted at `0`, rejected when negative.

**Against real PostgreSQL over real HTTP** — `api:check`, now **99 checks**. The BE-04 half: a repeat start returns the same attempt and the database holds exactly one row; **two simultaneous starts with one `clientRef` produce one attempt and no error** (§2.1); the same `clientRef` under a different learner is a different attempt, so the key is scoped and not global; an autosave stating its version succeeds and moves the version; a stale autosave is refused with `409`, **carries the current draft**, and leaves the stored answers untouched; an autosave stating no version still works; and starting *without* a `clientRef` still creates every time.

Migration written by hand, because `prisma migrate dev` needs a TTY it does not have here — then checked by `prisma migrate status`, which reports the database in sync with the schema rather than drifted.

---

## 7. Handoff

| Task | What it may now assume |
|---|---|
| `ACC-03` | §5 — attach is `POST /attempts` with a `clientRef`, replayable. No new endpoint |
| `RD-01` | Send `(lessonId, attemptMode, scopeId)` as `clientRef`. Owns the screen that resolves a `409 DRAFT_VERSION_CONFLICT`. Still read `BE-03` §6.5 on annotations first |
| `WRT-07` | Send `promptId` as `clientRef`. `WRT-04`'s local submissions already carry their own ids; a submitted attempt can use one as its `clientRef` for attach idempotency |
| `VOC-04` | Nothing here. Vocabulary reconciliation is yours, after §2 of the divergence record is settled |
| `BE-05` | Unchanged |

---

## 8. Traceability

| Source | Contribution |
|---|---|
| `docs/architecture/be-02-core-data-model.md` §2.1, §2.2 | The skill-agnostic schema this preserves, and the deferral it answers |
| `docs/architecture/be-03-api-endpoints.md` §6.1, §6.2 | The create-every-time behaviour kept intact, and submit's existing idempotency |
| `docs/architecture/plat-02-cross-client-api-contract.md` §3.1, §7 | Local ids never promoted; one spelling per operation |
| `apps/web/src/storage/reading-exam/attemptDraftStorage.ts`, `storage/writing/writingDraftStorage.ts` | The two different draft keys that made §2's inversion necessary |
| `docs/architecture/voc-04-client-server-vocabulary-divergences.md` §2 | Why vocabulary is out of scope (§4) |
