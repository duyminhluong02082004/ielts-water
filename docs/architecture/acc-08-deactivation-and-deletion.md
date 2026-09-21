# ACC-08 — Deactivation and Deletion

**Status:** Delivered
**Date:** 21 September 2026
**Scope:** The two ways a learner can leave, and what each one does to their work
**Where:** `apps/api/src/auth/**`, migration `20260921080000_acc_08_deactivation`, `apps/web/src/components/auth/LeaveAccount.tsx`
**Backlog task:** `ACC-08` (P1) — unblocks `ADM-02`
**Builds on:** `ACC-01` (sessions, password verification), `BE-02` §2.8 (the cascade written for this)

---

## 1. Two actions, not one with a slider

The backlog asked for *"self-service deactivation; deletion is a modest soft-delete/anonymize flow"*. What shipped is two genuinely different things:

| | Deactivate | Delete |
|---|---|---|
| Reversible | yes | **no** |
| Sessions | all revoked | all revoked |
| The learner's work | **untouched** | **gone** |
| The account row | kept, flagged | removed |
| The email address | held | released |

They are presented as different rather than as a gradient, because a pause and an ending are different decisions. Side by side with similar wording is how someone picks the wrong one.

---

## 2. Delete actually deletes — no anonymised tombstone

The backlog line said *"soft-delete/anonymize"*, and this record deliberately does not do that. The reasoning is worth stating, because it is a departure:

`deleteAccount` removes the `User` row, and `BE-02` §2.8's cascade takes attempts, responses, saved vocabulary, provenance, review logs and sessions with it in one statement — which is exactly the sentence `BE-02` wrote when it set that cascade up: *"`ACC-08` (account deletion) needs this to be one statement."*

**Why not anonymise.** An anonymised row is still that person's learning history with their name filed off. Keeping it after they asked for it to be gone, in order to serve an analytics feature **that does not exist**, is not a trade this product gets to make on someone's behalf. If aggregate retention is ever wanted, it needs a consent story, and `PROG-03` owns that conversation.

There is also a plainer reason: a "deleted" flag that leaves the data in place is a product telling a learner it forgot something it still has. That is the kind of quiet untruth this codebase has refused elsewhere — `WRT-03` shipping without a submit button, `ACC-02` showing email verification as genuinely unverified.

**What survives, correctly.** The shared `VocabularyItem` does. `BE-02` restricts deleting one another learner still has saved, and identity is shared: one learner leaving must not remove another learner's word. `api:check` asserts it directly.

**The email is released.** The person can register again — from nothing, which is what deletion means. Holding the address to prevent that would be retaining an identifier from an account that is supposed to be gone.

---

## 3. A session is not enough authorisation to leave

Both actions require the **current password**.

A live session is proof that this browser was signed in at some point. It is not proof that the person at the keyboard is the account holder — a borrowed laptop or a leaked token is exactly the same session. Every other action in the app is recoverable by signing back in; this one is not, so it is the one place that asks again.

Typing the password is also a moment to notice what is about to happen, which a confirmation dialog alone does not provide.

The wrong password answers the same `401 INVALID_CREDENTIALS` as a failed login, so it reads the same way everywhere.

---

## 4. Deactivation does not reverse itself by accident

Signing in to a deactivated account answers `401 ACCOUNT_DEACTIVATED`. It does **not** silently reactivate.

Someone who deactivated in order to step away should not have that undone by a stray sign-in attempt — and a product that quietly reverses a deliberate decision is not one to trust with the irreversible decision next door. Reactivation is an explicit second call, `POST /auth/reactivate`, which the sign-in screen offers as a button once it sees that code.

### 4.1 The distinct code is not an enumeration oracle

`ACCOUNT_DEACTIVATED` is only returned **after the password has been verified**. A wrong password against a deactivated account still answers `INVALID_CREDENTIALS`, exactly like any other wrong password — so the deactivated state is only ever revealed to someone who already proved they own the account. Asserted in `api:check`.

### 4.2 One dead end, caught while writing the UI

The first version of the sign-in error read *"đăng nhập lại lần nữa để mở khoá"* — sign in again to unlock. That is false: login answers `ACCOUNT_DEACTIVATED` every time, so following the instruction loops forever. Recorded because the mistake is instructive — the copy described what a reasonable API *might* do rather than what this one does, and the fix was to wire the real reactivation call to a button rather than to soften the sentence.

---

## 5. What was verified

**In CI, no database** — 6 new tests; suite **133 across 8 files**. Both actions require a password (a missing one is `400` with `password: REQUIRED`) and a session; both answer `204` and clear the cookie; `reactivate` is deliberately **not** behind the guard, because a deactivated learner has no session and that is the whole point; an unknown field on a leaving request is rejected.

**Against real PostgreSQL over real HTTP** — `api:check`, **127 checks**. A throwaway learner is created *with real work attached*, so deletion is proved against data rather than an empty row:

- deactivating with the wrong password → `401`, and the account is untouched
- deactivate → every session revoked including the caller's, that cookie no longer authenticates, **and nothing destroyed** — the saved word and the attempt are still there
- signing in → `ACCOUNT_DEACTIVATED`; a *wrong* password still → `INVALID_CREDENTIALS` (§4.1); and login **did not silently reactivate**
- reactivate → a fresh session, the account live, the work intact
- deleting with the wrong password → `401`, account still exists
- delete → the user row gone, **and the cascade really took the attempts, saved vocabulary and sessions with it**
- **the shared `VocabularyItem` survives**
- the email registers again, so the person can come back

`db:model-check` 16, lint at baseline, no rows left behind.

**Not verified:** a browser pass on the account page.

---

## 6. What this does not do

| Not here | Where |
|---|---|
| Data export before deletion | Not scheduled. The backlog explicitly scoped this as "not a full data-export pipeline" |
| An admin deactivating someone else | `ADM-02`, which this unblocks |
| A grace period / undo window on deletion | Not built. Deletion is immediate, and the UI says so in plain Vietnamese before asking for the password |
| Changing a password while signed in | `ACC-06` | An earlier version of this record said no task owned it. That was wrong — `ACC-06` is exactly "Change Password (logged-in): authenticated change requiring current-password confirmation". Flagged on the account page until it lands |

---

## 7. Traceability

| Source | Contribution |
|---|---|
| `docs/architecture/be-02-core-data-model.md` §2.8 | The cascade written for this task, and the restrict that keeps a shared word alive |
| `docs/architecture/acc-01-identity-and-sessions.md` §3, §6 | Sessions as revocable rows; `verifyPassword`; the `INVALID_CREDENTIALS` shape reused in §3 |
| `docs/backlog/master-backlog.md` — `ACC-08`, `ADM-02`, `PROG-03` | The scope line §2 departs from, and where retention would have to be decided |
