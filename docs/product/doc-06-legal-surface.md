# DOC-06 — Minimal Legal and Compliance Surface

**Status:** Delivered. **Not legally reviewed, and the pages say so**
**Date:** 22 September 2026
**Scope:** A plain-language Terms of Service and Privacy Notice — what is collected, why, and what a learner can do about it
**Where:** `apps/web/src/data/legal/legalContent.ts`, `/privacy`, `/terms`, linked from the footer
**Backlog task:** `DOC-06` (P1) — *"must exist before `DEP-02` (production)"*

---

## 1. The one thing that made this worth doing properly

A privacy notice is usually written from memory, and is usually wrong. This one was written **against the schema, column by column**, and against the code that talks to third parties.

Doing it that way found the disclosure that matters most:

> **Quick Translate sends the learner's selected text to DeepL.**

That is a third party receiving learner input. It is entirely reasonable as a feature, and it is exactly the kind of fact a notice written from memory leaves out — because the person writing it is thinking about accounts and cookies, not about which features make outbound calls.

It is disclosed plainly, along with what is *not* sent: no email, no name, no identifier — only the selected text and the sentence around it, which is what `RD-22A`'s request shape actually contains.

---

## 2. What the notice says, and how each claim was checked

| Claim | Checked against |
|---|---|
| The account fields stored | `User` model — email, `passwordHash`, `displayName`, `role`, `emailVerified`, `failedLoginAttempts`, `lockedUntil`, `deactivatedAt`, timestamps |
| Passwords cannot be read back | `ACC-01` §2 — scrypt. The notice says *"đã băm (scrypt)"* rather than the vaguer "encrypted", which would be untrue |
| Session fields, and why `userAgent` exists | `Session` model; `ACC-07`'s reason — so a learner can recognise their own session — and that it never authenticates |
| Only a hash of the session token is stored | `ACC-01` §3 |
| The learning data stored | `Attempt`, `AttemptResponse`, `SavedVocabularyItem`, `VocabularyProvenance`, `VocabularyReviewLog` |
| Some data is only in the browser | `WRT-04`, `VOC-08` — writing drafts, submissions and part of the vocabulary store are `localStorage`, so the notice says they are not readable by us and are lost if browser data is cleared |
| Exactly one cookie, `httpOnly`, `SameSite=Lax` | `ACC-01` §4 |
| No analytics, no ad pixels, no tracking | Searched; there are none. So the notice also explains **why there is no cookie banner** — there is nothing to consent to |
| What a learner controls | `ACC-02`, `ACC-06`, `ACC-07`, `ACC-08` — every control named on the page exists and works |
| Deletion is real, with one deliberate exception | `ACC-08` §2 — and the exception is stated: the shared `VocabularyItem` survives because it belongs to no one learner, while the record that *you* saved it is deleted |

Nothing on the page describes a feature that does not exist. Two absences are stated **as absences** rather than omitted: there is no email notification of changes to the terms, because `MSG-01` has not landed — the notice calls that *"a real limitation, not a choice"*.

---

## 3. What the Terms deliberately do *not* claim

- **No band score for Writing.** `WRT-01` §6.4 forbids the product assigning one, so the Terms say plainly that it does not score essays and does not predict an IELTS result. A Terms page implying otherwise would contradict the product's own rule.
- **The Reading band estimate is explained, not promised.** A conversion from correct answers, for a sense of level — not an exam result.
- **No affiliation.** The four criteria are presented as a Vietnamese rendering used as a self-review lens, explicitly not the official band descriptors, and the product states it is not affiliated with IELTS, Cambridge, IDP or the British Council. `CNT-01` §5.3 recorded why paraphrasing rather than reproducing was the safe route; this is that decision surfaced to the learner.
- **No training on learner content.** Stated because it is true, and because people now assume the opposite by default.

---

## 4. The honest limitation

The pages say, in Vietnamese, that this is a student project, that the text was written truthfully from what the code actually does, and that **it has not been reviewed by a lawyer.**

That belongs on the page rather than only in this record. A polished legal page on a student project invites a reader to assume a level of diligence that is not there, and the notice is more trustworthy for saying where it stops. If this ever becomes a real service, the text is a good starting point and a poor finishing one.

---

## 5. What this unblocks, and what it does not

| | |
|---|---|
| `DEP-02` | Unblocked on this axis — the pages exist and are linked. Whether the *hosting* is ready is `DEP-01`'s question |
| `ACC-04` (email verification) | When it lands, the privacy notice gains a line about verification emails and the Terms lose the "we cannot notify you" limitation |
| Cookie consent | Not needed, and §2 explains why — rather than leaving a future reader to wonder whether it was forgotten |
| Data export | Not built. The backlog scoped `ACC-08` as *"not a full data-export pipeline"*, and the notice does not promise one |

---

## 6. Traceability

| Source | Contribution |
|---|---|
| `apps/api/prisma/schema.prisma` | The data inventory in §2, read column by column |
| `apps/api/src/quick-translate/**` (`RD-22A`) | The third-party disclosure in §1 |
| `docs/architecture/acc-01-identity-and-sessions.md` §2, §3, §4 | Password hashing, session storage, the single cookie |
| `docs/architecture/acc-07-*` / `ACC-07`'s row | Why `userAgent` is stored and shown |
| `docs/architecture/acc-08-deactivation-and-deletion.md` §2 | Deletion is real; the shared-word exception |
| `docs/product/wrt-01-writing-mvp-specification.md` §6.4 | Why the Terms refuse to claim a Writing score |
| `docs/product/cnt-01-content-authoring-and-provenance.md` §5.3 | The descriptor-paraphrasing decision §3 surfaces |
