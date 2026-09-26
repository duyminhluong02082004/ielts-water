# VOC-04 — server contract (V5-05)

## 1. Scope: exactly what the working roadmap's V5-05 asked for, nothing wider

`docs/roadmap/thesis-working-roadmap-v5.md`'s `V5-05` row, and the "CORRECTIONS
(25/09/2026)" note in the same source spreadsheet's Basis sheet, specify this
precisely enough that there was nothing to guess:

- **Schema**: only `isFavorite Boolean @default(false)`. Explicitly no
  ease-factor column — `difficulty` (1–5) already is the scheduler's
  ease-like state, and `interval`, `status`, `reviewCount`, correct/wrong
  counts and `nextReviewAt` already exist (`BE-02`).
- **API/service**: preserve `savedAt` when migrating vocabulary; accept
  initial review state on first save; an agreed `provenance.payload` shape
  for Manual Selection/Quick Translate display data; `expectedReviewCount`
  on reviews with `409` on conflict; `isFavorite` on update.

This record covers only that. The client-side half —`V5-08`, "web sync":
push/pull by `clientItemId`, the read model that builds items from server
data when the local selection is missing, conflict/duplicate handling — is
`@duyminhluong02082004`'s, unstarted by this record, and not described here.

## 2. Why `savedAt` and the initial review state are create-only

A learner who already has a browser-only vocabulary (`VOC-08`'s local
identity model) and then signs in for the first time is not making a new
save — they are handing the server history it never had. Two things follow
from that, and both are enforced the same way: **applied in the `create`
branch of `save()`'s upsert only, never in `update`.**

- `savedAt`: if the server stamped "now" for a migrated word, every migrated
  item would look freshly saved today, which breaks anything sorted or
  filtered by recency (`list()`'s default ordering, `dueOnly`'s window).
  The caller supplies its own original timestamp; omitting it keeps `BE-03`'s
  shipped behaviour (`@default(now())`) exactly.
- `initialReviewState` (`status`, `difficulty`, `reviewCount`,
  `correctCount`, `wrongCount`, `lastReviewedAt`, `nextReviewAt`,
  `reviewIntervalDays`): the same reasoning as `savedAt`, applied to the
  whole schedule rather than one field. A migrated word that already has
  three correct reviews and a six-day interval must not land back at `NEW`,
  difficulty 3, zero reviews.

Both are create-only for the same reason the existing rule
("an existing save keeps its status and schedule") is: a **later
re-encounter of a row that already exists must never move state a caller
supplies now, no matter how it is labelled.** A learner who saved a word
locally, then later re-encounters it in a different lesson, could otherwise
have their real progress overwritten by a second migration attempt (a retry,
or a second device's local copy) that happens to carry a different, stale
`initialReviewState`. `api:check` proves this directly: a second `save()` call
against an already-migrated `clientItemId`, carrying a deliberately different
`savedAt` and a bogus `initialReviewState`, changes neither.

## 3. `provenance.payload` needed no server change

`R-04` in the working roadmap named this as a gap: "Manual Selection / Quick
Translate display data exists only in the browser." Nothing here required a
schema or validation change to fix it, because `VOC-03` already made
`VocabularyProvenance.payload` an opaque, unconstrained `Json?` column —
"no non-Reading consumer may be written against its internal shape"
(`PLAT-02` §7.3). The FE side of `VOC-04` (`V5-08`) can put `translation` and
`contextSentence` into that payload today and the server stores and returns
it unchanged, exactly as it already does for Reading's
`paragraphId`/offsets. The "agreement" the roadmap refers to is a naming
convention between the two client call sites, not a server contract — and
recorded here so nobody goes looking for a server change that was never
needed.

## 4. `expectedReviewCount` — the same shape as `BE-04`'s `expectedDraftVersion`

Two devices can review the same word between syncs (the exact scenario
`V5-11`'s PWA Review Session and the web client will both write to). A caller
that states the `reviewCount` it last read is refused with
`409 REVIEW_COUNT_CONFLICT` if it has moved since — carrying `details.current`,
the full current state, for the same reason `BE-04`'s `DRAFT_VERSION_CONFLICT`
does: a bare `409` leaves a client with nothing to reconcile against.
Optional, so a caller that omits it (`BE-03`'s shipped shape) keeps working
unchanged — proved directly in `api:check` (a review with no
`expectedReviewCount` still succeeds after the conflict/success pair above
it).

## 5. What was verified

- `test/vocabulary.e2e-spec.ts` — the contract without a database:
  `savedAt`/`initialReviewState` are accepted and passed through on save;
  an out-of-range `difficulty` inside `initialReviewState` is rejected;
  `isFavorite` is accepted on update; `expectedReviewCount` is accepted on a
  review. `test:e2e` 166 → 170.
- `npm run api:check`, over real HTTP against real Postgres: migrating a
  word preserves its `savedAt` and initial schedule rather than the
  server's clock/defaults; a later re-encounter of the same migrated row
  moves neither; `isFavorite` round-trips through update and survives an
  unrelated update that omits it; a stale `expectedReviewCount` answers
  `409 REVIEW_COUNT_CONFLICT` with the current state attached; the correct
  `expectedReviewCount` is accepted and advances the count; omitting it
  entirely still works (unchanged `BE-03` behaviour). 182 → 191.
  Run against a throwaway `postgres:16-alpine` container on a non-standard
  port rather than the usual Compose one — the Compose container's port
  (`55432`) fell into a Windows-reserved ephemeral range this session
  (`netsh interface ipv4 show excludedportrange` showed `55384–55483`
  excluded, the same obstacle the `DEP-01` PR recorded), and freeing it
  needs an elevated `net stop/start winnat` this environment can't run. All
  nine migrations, including this one, applied cleanly to a fresh database
  in the same run.
- `npm run access:check` — unaffected (no route added or changed here);
  reconfirmed at 47.
- `npm run db:model-check` — unaffected; reconfirmed at 18.

## 6. Traceability

- Backlog: `VOC-04` (server-contract slice); roadmap: `V5-05`,
  `docs/roadmap/thesis-working-roadmap-v5.md`.
- Code: `apps/api/prisma/schema.prisma`, migration
  `20260926060000_voc_04_is_favorite`; `apps/api/src/vocabulary/
  vocabulary.schema.ts`, `vocabulary.service.ts`.
- Tests: `apps/api/test/vocabulary.e2e-spec.ts`,
  `apps/api/src/scripts/api-check.ts`.
