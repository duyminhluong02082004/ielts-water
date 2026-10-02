# NOTIF-01 — Shared Notification Architecture

**Status:** Decided, and built in-app by `NOTIF-02` (2 October 2026) — see §9 for what was built and where it departs from the sketch
**Date:** 22 September 2026
**Scope:** One notification system for the whole product: what counts as a notification, who may send one, how a learner controls them, and which channel comes first
**Backlog task:** `NOTIF-01` (P2) — unblocks `VOC-05`, `ACC-10`, `NOTIF-02`

---

## 1. The rule everything else follows from

> **A notification must be about something the learner asked for, or something that happened to their account. Nothing else.**

This is the decision worth making before any code, because the alternative is the industry default and it arrives by accident. *"You haven't practised in 3 days!"*, *"Your streak is about to break!"*, *"5 learners studied today — don't fall behind"* — none of those are information. They are pressure, dressed as information, and they work by making someone feel bad.

This product has spent several tasks refusing to do the equivalent elsewhere: `WRT-01` §6.4 forbids scoring an essay the product cannot read; `WRT-04` refuses to tally self-check ticks because a tally is a score with the numbers filed off; `ACC-02` shows email verification as genuinely unverified rather than as a hopeful "pending". **Notifications are where that principle is hardest to keep**, because nudging is the one growth lever that reliably works, and it will be proposed.

So the rule is written down first, with the test: *if the learner did not ask for this, and nothing happened to their account, it is not a notification.*

---

## 2. Three categories, and only three

| Category | Example | Can it be turned off? |
|---|---|---|
| **Security** | *"Your password was changed"*, *"A new device signed in"* | **No.** Not a preference — the whole value is arriving when the learner did not expect it, because that is the case where it matters |
| **Requested** | A due-review reminder the learner opted into (`VOC-05`); a teacher's reply on their essay (`TCH-04`) | **Yes**, per category, including off entirely |
| **Product** | *"Listening is now available"* | **Yes**, and **off by default.** A product announcement is marketing wearing a helpful expression, and opting in should be a choice rather than a thing to undo |

**There is no fourth category, and adding one needs a record.** "Engagement", "re-activation" and "streak" notifications all fail §1's test, and the reason they get built is that someone adds them one at a time without anyone deciding a category exists.

---

## 3. In-app first, and what that actually means

The backlog says *"in-app first"*. Concretely:

1. **In-app** — a list the learner opens, plus an unread marker. Available now; needs no third party and cannot reach someone who is not looking, which is exactly the right property for a first channel.
2. **Email** — blocked on `MSG-01`. Only `Security` and explicitly-opted-in `Requested` notifications are ever eligible; `Product` never is without a separate opt-in, because an unsolicited product email is the thing spam rules exist about.
3. **Push** — needs a native client (`MOB-*`). Not scheduled, and mentioned only so nobody designs the preference model as if it did not exist.

**The same notification must render in every channel from one definition.** A notification that says one thing in-app and another in email is two features pretending to be one, which is how the tone rule in §1 gets broken in the channel nobody is reviewing.

---

## 4. The preference model

`VOC-05` asks for frequency, time and snooze. All three belong here rather than in `VOC-05`, because the second feature that wants reminders would otherwise build its own.

| Setting | Scope | Why |
|---|---|---|
| **On / off** | per category, per channel | A learner may want vocabulary reminders in-app but not by email. One global switch forces a choice nobody wants to make |
| **Frequency** | per category | Immediate, daily digest, weekly digest, or off. A digest is the honest answer to "I want these but not twelve of them" |
| **Preferred time** | per learner | One setting, not per category — nobody wants to specify a quiet hour four times. Stored as a local time plus the learner's timezone, because "08:00" means nothing without one |
| **Snooze** | per category | A dated pause, not a hidden off-switch. It must expire on its own and the UI must say when |

**Two rules about defaults**, because defaults are the actual policy:

- **Requested is off until requested.** The name is the rule. A due-review reminder a learner never asked for is a `Product` notification in disguise.
- **A default must be defensible in one sentence to the learner it applies to.** If explaining it feels awkward, it is the wrong default.

---

## 5. Who may send one

Only the task that owns the event. `VOC-05` owns due-review reminders; `ACC-0x` owns security notices; `TCH-04` owns teacher replies. There is no general "send a notification" surface for arbitrary copy — an admin broadcast is `ADM-0x` and needs its own record, because a freeform broadcast tool is how §1 gets bypassed by someone in a hurry.

**No notification is generated from an absence.** "Hasn't practised in a week" is an absence. Every notification traces to a thing that happened — a review became due, a password changed, a teacher replied — and that constraint is what makes §1 enforceable rather than aspirational.

---

## 6. What the data model will look like

Sketched, not built (§7). Recorded so `VOC-05` and `ACC-10` can design against the same shape:

- **`Notification`** — `userId`, `category`, a `kind` owned by the sending task, a `payload` the sender shapes and nobody else reads, `createdAt`, `readAt`. The opaque payload is the same choice `BE-02` §2.1 made for `draftState` and `VOC-03` made for provenance: the sender owns the shape, and the notification table does not pretend to understand it.
- **`NotificationPreference`** — `userId`, `category`, `channel`, `enabled`, `frequency`, `snoozedUntil`, plus `preferredHour` and `timezone` on the `User`.
- Deleting a `User` cascades, the same as everything else in `BE-02` §2.8.

**Security notifications have no preference row** and never read one. A lookup that could return "off" for a security notice is a lookup that will, eventually, one bug at a time.

---

## 7. Nothing is built here, and that is the point

`NOTIF-01`'s row is *"Shared Notification Architecture Definition"* — a definition. Building the table and the UI now would mean building `VOC-05`'s reminder without `VOC-05`'s product thinking, and an in-app list with nothing to put in it.

What this record unblocks is the **agreement**: `VOC-05`, `ACC-10` and `NOTIF-02` can now be designed knowing there is one system, three categories, a per-category preference model and the §1 rule. The first of them to need a notification builds the table, against this shape.

| Task | What it may now assume |
|---|---|
| `VOC-05` | Reminders are a `Requested` notification, off until asked for, with frequency/time/snooze from §4 rather than its own settings |
| `ACC-10` | Notification preferences are one section of the settings hub, grouped by category |
| `NOTIF-02` | Email is a channel of this system, not a parallel one. `MSG-01` provides delivery; the tone and eligibility rules are §1 and §3 |
| `TCH-04` | A teacher reply is `Requested`, and the learner can turn it off |
| Anyone proposing a streak or re-engagement notification | §1 and §5. It needs a record that argues past them, not a ticket |

---

## 8. Traceability

| Source | Contribution |
|---|---|
| `docs/backlog/master-backlog.md` — `NOTIF-01`, `VOC-05`, `ACC-10`, `NOTIF-02` | The scope line, and the three tasks waiting on it |
| `docs/product/wrt-01-writing-mvp-specification.md` §6.4 | The refusal §1 generalises |
| `docs/product/wrt-04-submit-review-history.md` §2.1 | "A tally is a score with the numbers filed off" — the same shape of reasoning |
| `docs/architecture/be-02-core-data-model.md` §2.1, §2.8 | Opaque payloads; the cascade §6 reuses |
| `docs/architecture/acc-01-identity-and-sessions.md` | The security events §2 makes unconditional |

---

## 9. Built: NOTIF-02 (in-app)

The first features to need notifications built the system against this record.

**What sends what.** Every kind traces to an event (§5):

| Kind | Category | Sent when |
|---|---|---|
| `writing.assessed` | Requested | An AI Writing assessment the learner asked for completes |
| `speaking.assessed` | Requested | An AI Speaking assessment the learner asked for completes |
| `listening.explained`, `reading.explained` | Requested | An AI explanation completes **slowly** — retried, or more than 30 s after it was asked for. A quick one is seen on the review page the learner is already on, so it is not repeated as a notification. Grouped per attempt ("3 câu…") |
| `security.password-changed` | Security | The password is changed, or reset with an emailed code |
| `security.new-sign-in` | Security | A sign-in from a browser + OS this account has not used before |
| `vocabulary.due` | Requested | Words are due, the learner turned the reminder on, and it is at or after their chosen local hour — at most once a local day |

**Where it departs from §4 and §6, and why.**

- **Preferences are per kind, not per category.** `Requested` holds both results the learner asked for (an essay assessment) and reminders they opt into (due words). §4's own rule — "Requested is off until requested" — only fits the reminder: an assessment *is* the request. So the only preference row today is `vocabulary.due`, off by default; results of requests always arrive, and security notices never read a preference (§6).
- **Channel, frequency and snooze are not built.** In-app is the only channel (§3), and one reminder a day at a chosen hour is the whole of `vocabulary.due`'s need. The columns will come with the first feature that needs them.
- **`KnownDevice`** is new. Sessions are deleted on sign-out, so they cannot remember which browsers are familiar; without this table every sign-in after a sign-out would look "new". The first browser on record (a new account, or one that predates the feature) is remembered silently.
- **Grouping.** `Notification.groupKey`: an unread notification with the same key is updated and re-dated instead of repeated.

**The bell.** Signed-in only. While anything is unread it rings in short bursts every 4 s until it is opened; opening marks everything read. Reduced motion keeps the badge and drops the swing. The unread count is polled once a minute while the tab is visible, on focus, and after each page change.
