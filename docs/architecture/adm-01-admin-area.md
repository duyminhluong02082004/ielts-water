# ADM-01 — Admin area, suspension, reports of people, appeals

Status: in review. Code: `apps/api/src/admin/*`, `apps/web/src/components/admin/*`, `apps/web/src/app/admin/*`, `apps/web/src/app/appeal`, and the report / login changes on web and mobile.

## 1. Scope

An area only admins use to run the system, plus the rules that keep it fair:

- `/admin` shell (web) with a sidebar: Tổng quan, Người dùng, Hồ sơ gia sư, Thanh toán, Khiếu nại buổi học, Khiếu nại tài khoản, Kiểm duyệt, Nhật ký. On narrow screens the sidebar folds into a menu button.
- The four pages that already existed (`/admin/tutors`, `/admin/payments`, `/admin/disputes`, `/admin/moderation`) render inside it unchanged in behaviour. They still wrap themselves in `ProductShell`; inside the admin layout `ProductShell` reads `AdminEmbedContext` and renders only its children, so there is one header and one footer.
- Overview, users, role change, suspension, bans, appeals, the audit feed.
- Reporting a person ("Báo cáo người dùng") with evidence, on web and mobile, and the automatic lock.
- Notifications and emails to the reported / suspended person.

Deferred (content visibility itself shipped in ADM-02; editing text is CNT-05): editing lessons / prompts / topics, publishing, content versions, bulk user operations, exports, a "delete user" action, community content clean-up tools beyond the existing hide / restore, per-admin permission scopes, and an in-app (mobile) appeal form (mobile opens the web appeal page).

## 2. Permissions matrix

| Capability | ADMIN | MODERATOR | Others |
|---|---|---|---|
| `/admin` pages in the web UI | all | only Kiểm duyệt (elsewhere "Bạn không có quyền xem trang này") | friendly no-access page; no data fetch |
| "Quản trị" in the account menu (desktop and mobile sheet) | yes → `/admin` | yes → `/admin/moderation` | hidden |
| `GET /admin/overview`, `/admin/users*`, `/admin/audit`, `/admin/appeals*` | yes | 403 | 403 (401 signed out) |
| Change a role / suspend / unsuspend / ban / mark contacted | yes | 403 | 403 |
| Moderation queue (`/moderation/*`) | yes | yes | 403 |
| Moderation `DISMISS` on a person | yes | yes | – |
| Moderation `ESCALATE` on a person | yes | yes | – |
| Moderation `SUSPEND` on a person (the "Khoá tài khoản" button) | yes | **403** | – |
| See the reporter of a report about a person, and its evidence | yes | yes | never (not the reported person, not other learners) |
| Report a person | any signed-in learner (not themselves) | same | same |
| Submit an appeal | the suspended person themselves, by email + password (no session) | | |

The web checks are a convenience. The API enforces every row with `@Roles` + `AuthenticatedUserGuard` and Zod validation (`ZodBodyPipe`).

Reports about posts and comments are unchanged: the reporter is still not shown to moderators (SOC-01). Only reports about a *person* show the reporter, to staff, because telling a real report from a pile-on needs it: a moderator sees the name, an **admin also the email**. **Never about yourself**: a reported moderator or admin gets, in the queue, a neutral "redacted" item (no reporter, evidence, counts or target details); the evidence route answers 403 for reports about yourself, and for a moderator also for reports about any staff account; an admin's own user page shows `reportsAgainstRedacted` with an empty list.

## 3. Endpoints

All under `/api/v1`. Error shape is the project's `{ error: { code, message, details? } }`.

### Admin (ADMIN only)

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/overview` | counts and aggregates (see §4) |
| GET | `/admin/users?q=&role=&status=&page=` | `status` = `active|suspended|banned|deactivated`; 25 per page; search = email or display name (case-insensitive) |
| GET | `/admin/users/:id` | profile, status, last active (newest session use), attempts per skill, tutor, bookings, posts/comments, reports against (with reporter + evidence counts), appeals, recent audit, AI usage per type for 7 / 30 days and the 20 most recent AI requests (type + time only) |
| POST | `/admin/users/:id/role` `{role, reason}` | 422 `CANNOT_CHANGE_OWN_ROLE`, `ROLE_UNCHANGED`, `LAST_ADMIN`, `USER_SUSPENDED` (cannot promote a suspended account to ADMIN) |
| POST | `/admin/users/:id/suspend` `{reason, reportIds?}` | 422 `CANNOT_SUSPEND_SELF`, `CANNOT_SUSPEND_ADMIN`, `REPORT_MISMATCH`; 409 `ALREADY_SUSPENDED` |
| POST | `/admin/users/:id/unsuspend` `{reason}` | lifts a suspension **or** a permanent ban; 409 `NOT_SUSPENDED` |
| POST | `/admin/users/:id/ban` `{reason}` | makes a suspension permanent; 409 `NOT_SUSPENDED`, `ALREADY_BANNED` |
| POST | `/admin/users/:id/contacted` `{note?}` | "Đã liên hệ qua email": stops the 30-day clock; 409 `NOT_SUSPENDED`, `ALREADY_CONTACTED` |
| GET | `/admin/audit?action=&actor=&target=&page=` | `action` is a prefix (`user.` finds all account actions); 30 per page; rows carry a Vietnamese `label`, the actor (`null` + `system: true` for automatic actions) and `target.userId` to link to |
| GET | `/admin/appeals?status=&page=` | each item has the suspension reason and linked reports with evidence |
| POST | `/admin/appeals/:id/decision` `{decision: APPROVE|REJECT, reason}` | approve lifts the suspension; reject keeps it |
| GET | `/admin/appeals/:id/images/:index` | short-lived signed URL, audited |

### Moderation (ADMIN or MODERATOR)

| Method | Path | Notes |
|---|---|---|
| GET | `/moderation/reports?status=` | now also `REVIEWING`; person items carry `account` (role, suspended, automatic, banned), per-report `evidence` and `reporter` |
| POST | `/moderation/actions` | actions `HIDE|RESTORE|DISMISS|ESCALATE|SUSPEND`; for `targetType: USER`: `DISMISS`, `ESCALATE`, `SUSPEND` (admin only; on an account the system already locked it *confirms* the lock instead). `HIDE`/`RESTORE` on a person → 422 `NOT_SUPPORTED` (the old blanket `NOT_SUPPORTED` for `USER` is gone) |
| GET | `/moderation/reports/:id/evidence/:index` | short-lived signed URL; audited (`report.evidence.view`) like tutor documents |

### Learners and the public

| Method | Path | Notes |
|---|---|---|
| POST | `/community/user-reports` (multipart) | fields `targetId`, `reason`, `details` (≥ 20 chars), optional `refs` (JSON list), up to 3 `images`. Replaces the JSON `/community/reports` for people: that route now accepts only `POST`/`COMMENT` (a `USER` target is a 400). |
| POST | `/auth/appeals/status` `{email, password}` | proves ownership; returns suspension reason, deadline, whether an appeal is open, `contactEmail`. 401 `INVALID_CREDENTIALS` (same lockout counter as sign-in), 409 `NOT_SUSPENDED`. **No session is created.** |
| POST | `/auth/appeals` (multipart) | `email`, `password`, `message` (≥ 20 chars), up to 3 `images`; 403 `ACCOUNT_BANNED`, 409 `APPEAL_ALREADY_OPEN`, 429 `WRITE_LIMIT` |
| POST | `/auth/login` | new answers: 403 `ACCOUNT_SUSPENDED` and 403 `ACCOUNT_BANNED`, both with `details.contactEmail` |

Both appeal routes sit under `/auth/` so the strict `auth` rate-limit tier applies, on top of the per-person rules below.

## 4. Overview figures

One query per figure, run together (counts / group-bys, no per-row loops). "Active 7 days" = distinct users with a session used or an attempt started in 7 days (one `COUNT(*)` over a `UNION`). Money comes from `PaymentsService.ledgerTotals()`, the same function the payments page now uses, with real and test mode kept apart. AI usage is counted from existing rows: `AnswerExplanation` and `ReadingParaphraseMap` (by `requestedById`), `WritingAssessment`, `WritingSentenceUpgrade`, `SpeakingAssessment` (AI assessor only), and `TutorMessage` with role `USER` (the learner's question is the request; the reply is its answer). No content is stored or shown.

## 5. Suspension, and how it differs from self-deactivation

| | Self-deactivation (ACC-08) | Suspension (ADM-01) |
|---|---|---|
| Who | the learner, with their password | an admin, or the automatic lock |
| Reversible by | the learner, via `reactivate` | **only an admin** (`unsuspend`) |
| Login | 401 `ACCOUNT_DEACTIVATED` | 403 `ACCOUNT_SUSPENDED` (after the password is proven, so it does not reveal that an address is suspended) |
| Data | kept | kept |
| Sessions | revoked | revoked in the same transaction as the flag |

Rules in code:

- `resolveSession` treats a suspended account as signed out (and deletes the session) — so a suspension bites on the very next request even for a session issued a moment earlier.
- `reactivate` answers `ACCOUNT_SUSPENDED` / `ACCOUNT_BANNED` and never clears the flag. `verifyEmailCode` and `resendEmailVerificationTo` ignore suspended accounts. Password reset does not create a session, so it cannot let a suspended person in; the next login still answers 403.
- Cannot suspend yourself or another ADMIN (demote first). Suspending is a guarded write (`WHERE suspendedAt IS NULL`), so two admins, or an admin and the automatic lock, cannot both "win".
- A manual suspension closes every open report about the person as `RESOLVED` (linked `reportIds` are validated to be about that person). An automatic one leaves them `REVIEWING` so they stay in the admin queue.
- Lifting dismisses the reports that led to it (`REVIEWING`/`RESOLVED` → `DISMISSED`) and approves a pending appeal. The automatic lock also **only counts reports made after the last lift** (`User.suspensionLiftedAt`, set inside the lift's own transaction; the audit entry is still written), so a report that was still `PENDING` during the suspension cannot re-lock the account at once; its evidence is kept.
- **Sign-in lockout**: the 8-failure lockout is checked first for every account state, and a wrong password on a suspended or deactivated account counts like any other (login, `reactivate` and the appeal proof share the counter). Otherwise a suspended account could be guessed at without limit, and never answering "locked" would reveal the suspension.
- **Sockets**: suspending or banning disconnects the person's Arena sockets at once (`UserSessionEvents` → `ArenaGateway`), fired right after the transaction commits, before the audit and notice writes.
- Re-filing a dismissed report is a guarded write (`WHERE status = 'DISMISSED'`); the loser of two simultaneous re-files deletes its uploaded screenshots and gets 409. An appeal past the deadline answers `ACCOUNT_BANNED` only if the ban really happened; if the ban lost a race (contact marked, appeal in time) the submission continues.
- Role and suspension writes are guarded together: `suspend` refuses ADMIN rows (and the automatic lock also MODERATOR rows) inside its `WHERE`, and promoting to ADMIN requires `suspendedAt IS NULL` in its `WHERE`, so a concurrent promote + suspend cannot produce a suspended ADMIN.
- The sweep's ban re-checks inside its transaction that nobody marked the person as contacted or appealed in time since it looked.
- **Suspended tutor**: hidden from the directory and its profile page (404), and unbookable (`slots`/`book` 404). Existing confirmed bookings are **left as they are** (the lesson, its payment and its refund / dispute path are unchanged — cancelling them is an admin's decision through the existing booking tools). The profile row is kept.
- **Community content** of a suspended person stays visible; moderators can hide individual posts/comments as before.
- Role is read from the database on every request (`resolveSession` selects `role`), so a role change applies from the person's next request with no sign-out. Tested.

## 6. Reporting a person

A report needs: a **reason** (Quấy rối, Lừa đảo / giao dịch ngoài nền tảng, Nội dung không phù hợp, Giả mạo, Khác), a **detail text of 20–1000 characters**, and **at least one piece of evidence**:

- up to **3 screenshots**, images only (PNG / JPEG / WebP, recognised by their bytes, not their names), 3 MB each, stored privately (`report-evidence/<reporterId>/<uuid>.<ext>`); admins and moderators open them through a 5-minute signed URL, and every view is audited;
- and / or **references to in-platform content** (up to 5): a post or comment *by the reported person*, or a booking *between the reporter and the reported person*. The server checks each reference exists and really involves them (422 `EVIDENCE_INVALID`).

Other rules: cannot report yourself (422 `OWN_CONTENT`); one report per reporter per person (409 `ALREADY_REPORTED`) — a *dismissed* report may be filed again (it reopens with the new text and evidence; the old screenshots are deleted), an open or upheld one may not; the existing 20-reports-per-day cap (429 `WRITE_LIMIT`).

Web: the report dialog on the community profile page and on the tutor page ("Báo cáo người dùng này"). The web dialog requires a screenshot (the API also accepts references only). Mobile: `UserReportSheet` on the community profile screen and the tutor screen (up to 3 images from the library, scaled to ≤ 1600 px JPEG).

## 7. Automatic lock

All numbers live in `apps/api/src/admin/moderation.constants.ts`.

**Rule.** After every new report about a person, the account is suspended automatically when it has **more than 3 counted reports — the 4th locks it** (`AUTO_LOCK_REPORT_THRESHOLD = 4`).

**What counts** (`selectCountedReports`, a pure function with unit tests), one per distinct reporter:

1. the report has evidence;
2. it is open (`PENDING`/`REVIEWING`) or upheld (`RESOLVED`) — never `DISMISSED`;
3. it was made in the last **90 days**;
4. the reporter's own account is **not suspended**;
5. the reporter's account is **at least 24 hours old**;
6. the reporter's email is verified — **only where the site requires verification** (`isEmailVerificationRequired`: SMTP configured or `AUTH_EMAIL_VERIFICATION=required`); where verification is optional the column means nothing, so it is not used.

**Suspended accounts**: a moderator cannot DISMISS reports about a currently suspended account (admin only); they may still dismiss PENDING reports about non-suspended people. **Rulings about staff**: a moderator cannot act on reports about themselves, and dismissing / escalating / suspending over reports about ADMIN or MODERATOR accounts is admin-only.

**Never ADMIN or MODERATOR.** They are not locked; the system writes an audit entry `user.auto_lock_skipped_staff` (at most once a day per person) for an admin to look at. The reports still show in the queue.

**Effects.** Same transaction as a manual suspension (flag, sessions, reports). Reports go to `REVIEWING` and the queue shows "ĐÃ KHOÁ TỰ ĐỘNG — chờ admin xem lại". The audit entry `user.auto_suspended` has `actorId = null`, `metadata.system = true` and lists the counted `reportIds`; the feed shows the actor as "Hệ thống". The overview has a work-queue line "tài khoản bị khoá tự động, chờ xem lại". An admin may **confirm** (queue button → `user.suspension_confirmed`, reports become `RESOLVED`) or **unsuspend**.

**Abuse risks and what limits them.**

- *Brigading with fresh accounts*: 24-hour minimum age, suspended reporters excluded, one report per reporter, a 20/day cap per reporter, evidence required. Not covered: a patient group of aged accounts, or reporters who really are many accounts of one person. A human sees every auto-lock in the queue and can lift it; the system never bans permanently by itself without a 30-day window in which the person can appeal.
- *Evidence quality is not judged by the machine* — a screenshot can be junk. That is why the lock is reversible, appealable, audited and queued for review.
- *Staff targeted by a pile-on* is flagged, not locked.
- *Reporter identity leaks*: never in the person's notification, email, or any API response they can call; shown to staff only.

## 8. Appeals, the 30-day clock and permanent bans

```
day 0   suspended (admin or automatic)
        - sessions revoked, notice + email: reason, deadline (day 30), how to appeal
        - clock running
day 23  (7 days left) reminder, once ........................ only if the clock is still running
        |
        |-- person appeals (any time in 0..30)  ---> clock STOPS
        |-- admin marks "Đã liên hệ qua email"  ---> clock STOPS
        |
day 30  no appeal, no contact  ---> the sweep makes it a PERMANENT BAN (actor "system")
        - notice + email; login says ACCOUNT_BANNED; the appeal form is closed

after the clock stopped: stays SUSPENDED until an admin decides
   appeal approved ......... unsuspended (audit, notice + email)
   appeal rejected ......... stays suspended, clock NOT restarted (it stays stopped), notice + email with the reason
                              the person may appeal again; the admin may choose "Khoá vĩnh viễn" explicitly
   admin "Khoá vĩnh viễn" .. permanent ban at any time (a pending appeal is rejected with the ban reason)
   admin "Gỡ khoá" ......... lifts a suspension or a ban (audit user.ban_lifted, notice + email)
```

**Appeal flow.** The login error `ACCOUNT_SUSPENDED` shows "Khiếu nại / gửi bằng chứng" (web `AuthForm`; mobile `AuthForm` opens the web page) → public page `/appeal`. Step 1: email + password → the suspension reason, the deadline, any open appeal. Step 2: a text (≥ 20 chars) and up to 3 images → submit. Credentials are checked on every call; wrong ones are the same 401 and the same failed-attempt counter as sign-in; an account that is not suspended gets 409 `NOT_SUSPENDED`; **no session is ever created**. One open appeal at a time (database: partial unique index on `status = 'PENDING'`; plus an application check), at most 3 appeals per person per day, and a person past the deadline (sweep not yet run) is banned on the spot and refused. After a permanent ban the form is closed (403 `ACCOUNT_BANNED`) and only `ADMIN_CONTACT_EMAIL` is shown, if set.

**The clock.** An appeal stops it if it was made after the suspension and within 30 days of it (any outcome). `contactedAt` stops it too. It is derived, not stored: `clockStopped(suspendedAt, contactedAt, appealTimes)`. The reminder is sent once (`suspensionReminderSentAt` claimed with a guarded write).

**The job.** `SuspensionSweepService` — same pattern as the vocabulary reminder sweep: a timer started with the module (first run 30 s after start, then every 6 hours, `unref`'d). Each action is claimed with a guarded write (`bannedAt IS NULL`, reminder not yet sent), so it is idempotent and safe with two API instances. A ban by the job is audited `user.auto_banned` with `actorId = null`, `system: true`.

**Permanent ban.** Sessions stay revoked, the tutor profile stays hidden, login answers 403 `ACCOUNT_BANNED`, data is **kept, not deleted**. Only an ADMIN lifts it, with a reason.

## 9. Notifications and email

Web (the bell) **and** email, in Vietnamese, from `notification-kinds.ts` and `renderModerationEmail` (`email-templates.ts`), sent by `ModerationNoticeService`. None of them has a reporter field — the service is only ever given the person's id and an admin's own words.

| When | Kind | Notes |
|---|---|---|
| reported | `moderation.reported` | generic; **at most one per person per 24 h** (`REPORTED_NOTICE_THROTTLE_MS`), so a pile-on cannot spam them |
| suspended (manual or automatic) | `moderation.suspended` | reason, the day-30 deadline, how to appeal, contact email if set |
| 7 days before the deadline | `moderation.suspension_reminder` | once |
| permanent ban | `moderation.banned` | |
| lifted | `moderation.lifted` | |
| appeal decided | `moderation.appeal_decided` | approved or rejected, with the reason |

Notices are best-effort, like every notification: a failed email never undoes a suspension. A suspended person cannot read the bell, so the **email** is what reaches them; the bell copy is there for when they are lifted.

## 10. Data stored and retention

- `User`: `suspendedAt`, `suspendedReason`, `suspendedById` (null = the system), `suspensionContactedAt`, `suspensionReminderSentAt`, `bannedAt`.
- `Report`: `evidenceImageKeys` (storage keys), `evidenceRefs` (JSON `[{kind, id}]`), `hasEvidence`.
- `SuspensionAppeal`: `userId`, `status`, `message`, `imageKeys`, `suspendedAt` (the suspension it is about), `decidedById`, `decisionReason`, `decidedAt`.
- `AuditLog`: unchanged table; new actions are listed in `audit-labels.ts`.
- Screenshots are **private** storage objects, never public URLs. Retention: they are kept as long as the report / appeal row exists (so the decision can be reviewed and re-reviewed); a reopened (re-filed) report deletes its old screenshots; deleting an account cascades its appeals and its own reports (rows), but **screenshots of those rows are not yet deleted from storage** — a known gap, with the same shape as tutor documents. **No automatic retention period** is set; a policy (for example "delete evidence N days after the decision") is a product / legal decision left open, and the keys are on the rows so a cleanup job can be written.
- Evidence must not contain identity documents; the audit metadata holds ids and counts only (never message text or image content).

## 11. Migration impact

Three migrations (the third is one nullable column, `User.suspensionLiftedAt`, in `20261204120000_adm_01_suspension_lifted_at`), all **additive**; no existing row is rewritten, no column dropped or retyped, no data backfill.

1. `20261204100000_adm_01_suspension` — three nullable columns on `User` (`suspendedAt`, `suspendedReason`, `suspendedById`); two new `ReportReason` values (`SCAM`, `IMPERSONATION`).
2. `20261204110000_adm_01_evidence_appeals_ban` — `User.bannedAt`, `suspensionContactedAt`, `suspensionReminderSentAt` (nullable); `Report.evidenceImageKeys` (`TEXT[]` default empty), `evidenceRefs` (`JSONB`), `hasEvidence` (`BOOLEAN` default false); new enum `AppealStatus`; new table `SuspensionAppeal` (FK to `User` with cascade, a partial unique index "one PENDING appeal per user", two plain indexes); a partial index `User(suspendedAt) WHERE suspendedAt IS NOT NULL`.

Effects on existing data and code: every existing user is "not suspended"; every existing report keeps `hasEvidence = false` (posts and comments need none, and old reports about people cannot count towards an automatic lock, by design). `ALTER TYPE … ADD VALUE` cannot be used inside the same transaction as a use of the value — the migration only adds them. Rolling back the code without the migration is safe; rolling back the migration drops suspension state. The JSON `POST /community/reports` no longer accepts `targetType: USER` (a 400); web and mobile clients are updated to the multipart route in the same change — an old mobile build that still sends the JSON form gets a 400 and its "Báo cáo" on a person shows the generic error until updated.

`ACC-09`'s structural test ("no shipped code writes `User.role`") is deliberately changed: it now pins an allowlist of exactly one writer (`admin/admin-users.service.ts`), and offline CLI seed scripts are excluded. While doing so the test's regular expression turned out to contain a stray backspace character (`\b` mangled to a control character), which made the original check match nothing; it now really scans (`data: { role: x }`, shorthand `data: { role }`, `data: { a, role }`). Remaining limits: a write built elsewhere and passed in as `data`, a spread, or a nested object before `role` in the same block is not seen; offline CLI scripts are excluded.

## 12. Configuration

- `ADMIN_CONTACT_EMAIL` (optional, `apps/api/.env.example`): the address shown to suspended or banned people and in the suspension emails. Unset or invalid → the line is simply not shown (it never stops the API from starting).
- Storage must be configured (`STORAGE_DRIVER`…) for screenshots; without it an image report / appeal answers 503 `STORAGE_NOT_CONFIGURED`, and reports with only references still work.

## 13. Tests

`apps/api/test/admin.e2e-spec.ts` (49 tests; the database ones run with `TEST_DATABASE_URL`, with the email provider and storage replaced by in-memory fakes): the automatic-lock rules and the 30-day clock as pure functions; the last-admin rule against a stubbed database; access (401 / 403) to every admin endpoint; the overview shape; user search, filters, detail and AI usage counts without content; role changes (own role, unchanged, effective on the next request, audited); suspension (self, admin, sessions revoked, `ACCOUNT_SUSPENDED` at login, reactivate cannot undo, tutor hidden and unbookable, notice + email with the deadline); reporting a person (evidence validation, duplicates, reopen, rate limit, queue visibility, signed evidence links, audit); moderator DISMISS / ESCALATE vs admin SUSPEND; the automatic lock including every exclusion, staff exemption and "lifting stops old reports re-locking"; appeals (wrong password, not suspended, duplicate, no session, approve, reject, appeal again); contact mark; reminder once; ban once by the sweep, banned login, closed appeal form, admin lift; admin ban rejecting an open appeal; the audit feed (filters, labels, system actor); and the later hardening: sign-in lockout on suspended/deactivated accounts, concurrent 4th reports and concurrent re-files, counting only after a lift, redaction of reports, evidence and history about yourself (and about staff for a moderator), moderator dismiss on a suspended account, Arena socket disconnects, and the confirm-versus-lift race (stubbed).

Race handling at the deadline: the ban transaction and the appeal insert both lock the `User` row (`SELECT … FOR UPDATE`) and re-check state afterwards, so an appeal and a ban are strictly ordered; the ban claim also matches the exact `suspendedAt` it read. A moderator's DISMISS checks `suspendedAt` and writes (PENDING reports only) under the same row lock. Confirming an automatic lock is a guarded write (`suspendedAt` set and `suspendedById` null), so it cannot revive a lock an admin just lifted. An admin's own appeals list never shows reports about themselves.
