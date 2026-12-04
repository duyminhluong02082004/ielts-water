# ADM-02 — Content management: what learners can see

Status: in review. Code: `apps/api/src/content-visibility/*`, `apps/api/src/admin/admin-content.service.ts` (+ controller / schema), `apps/web/src/components/admin/AdminContentPage.tsx`, `apps/web/src/components/content/*`, `apps/web/src/lib/content/*`, and the learner pages / clients listed in §6.

## 1. Scope

Admins decide, from `/admin/content` ("Nội dung", ADMIN only), which lessons learners can see, for all four skills. Out of scope (still CNT-05): editing lesson text, prompts or answer keys, content versions, scheduling a publish date.

## 2. How content is stored today (survey)

| Skill | Where it lives | Visibility state before ADM-02 | Learner endpoints |
|---|---|---|---|
| Listening | DB `ListeningTest` (+ sections, questions, transcript, vocabulary) | `status` DRAFT / PUBLISHED | `GET /listening/tests`, `/tests/:slug`, `/questions`, `/transcript`; explanations service |
| Writing | DB `WritingTask` | `status` DRAFT / PUBLISHED / ARCHIVED | `GET /writing/tasks`, `/tasks/:slug`; assessment + sentence-upgrade services |
| Speaking | DB `SpeakingTopic` (+ questions, vocabulary) and `SpeakingMockTest` | same three states | `GET /speaking/topics`, `/topics/:slug`, `/mock-tests`, `/mock-tests/:slug`; recordings, examiner, assessment |
| Reading | **Files**: authored in `apps/web/src/data/reading`, exported to `apps/api/src/reading/content/reading-content.json`; the web bundles the same data | none (no row to carry one) | web: bundled catalogue + `/reading/[testId]/start|exam|study|attempts`; API: `GET /reading/lessons`, `/:slug`, `POST /:slug/check` (mobile) |

Other readers of content: the AI tutor page context, Progress catalog / completion targets, Arena vocabulary pool (published Speaking + Listening only), vocabulary "mistake words", explanations and paraphrase maps. There is no site search and no sitemap, so nothing to update there. The Teacher Readiness Audit is a web-side authoring panel over the same bundled data; it is not a learner surface and is unchanged.

The three DB skills already filtered lists and detail by `PUBLISHED`; what was missing was an admin switch, a way to keep the learner's own history readable, a refusal of new attempts, and anything at all for Reading.

## 3. Data model and migration

Migrations `20261204130000_adm_02_content_visibility` and `20261204140000_adm_02_hidden_at` (additive; nothing is dropped, rewritten or backfilled):

- `ALTER TYPE ... ADD VALUE 'HIDDEN'` on `ListeningContentStatus`, `WritingContentStatus`, `SpeakingContentStatus`. `HIDDEN` means "released, then taken down by an admin", which the admin page shows as **Đã ẩn**; `DRAFT` stays "never released" (**Bản nháp**). Every existing reader tests `status === "PUBLISHED"` (or `!== "DRAFT"` for history), so no existing row changes meaning.
- `hiddenAt TIMESTAMPTZ NULL` on `ListeningTest`, `WritingTask`, `SpeakingTopic`, `SpeakingMockTest` and `ContentVisibility`: set in the same guarded write that takes an item down from PUBLISHED, kept when it moves between HIDDEN and ARCHIVED, cleared when it is shown again. It starts the 24 h grace window of §4. Items already hidden when the migration runs have no `hiddenAt`, so they get no grace window.
- New table `ContentVisibility { id, skill, contentId (authored slug), hidden, reason, updatedById -> User (SET NULL), updatedAt, createdAt }`, unique `(skill, contentId)`. **No row = visible.** Un-hiding keeps the row with `hidden = false` so who and why are kept. The table is generic (any skill), but only Reading reads it; the other skills use their own status.

Migration impact: `prisma migrate deploy` is enough; code that predates the enum value (an old API instance during a rolling deploy) simply never sees a `HIDDEN` row it does not understand as visible, because it only ever matched `PUBLISHED`. Rolling back the code leaves the extra enum value and an unused table, both harmless. No change to `Attempt`, so history is untouched.

## 4. Visibility rules (one place: `ContentVisibilityService`)

Statuses are folded into one vocabulary: PUBLISHED, DRAFT, HIDDEN, ARCHIVED (Writing and Speaking only). Reading is PUBLISHED or HIDDEN.

| Action | PUBLISHED | HIDDEN / ARCHIVED | DRAFT |
|---|---|---|---|
| Appears in learner lists (web, mobile, API) | yes | no | no |
| Direct read of the content (`GET .../:slug`) | everyone | **410 `CONTENT_HIDDEN`** ("Bài này đang tạm ẩn.") except: an ADMIN (preview) and a learner who has any attempt on it (their own history / review) | 404 for everyone except ADMIN |
| Start a **new** attempt (`POST /attempts`) | yes | **410** | 404 |
| Replay an existing draft (`clientRef`), autosave, submit an attempt already in progress on the server | yes | **yes** | yes |
| Create the server attempt **at submit** for a draft kept on the learner's device (Reading, Listening, Writing do this) | yes | **yes if its `startedAt` is before `hiddenAt` and within 24 h of it** (`DRAFT_GRACE_MS`); otherwise 410 | 404 |
| Review of the learner's own submitted attempt, AI assessment / explanation of it, tutor context for it | yes | yes | yes for assessment / explanation (not DRAFT-excluded rows), tutor context needs the attempt |
| AI tutor page context without an attempt | yes | none (not discussed) | none |
| Arena vocabulary pool | included | excluded | excluded |
| Progress: the learner's own completions and titles | counted | **still counted and titled** | not counted |
| Progress: catalogue-wide totals (denominators) | counted | left out, unless this learner completed the item (then it counts on both sides, so never above 100%) | left out |

- **Grace window.** Reading, Listening and Writing keep a draft in the browser (or phone) and only create the server attempt at submit, so a hide would otherwise throw away work in progress. `POST /attempts` therefore accepts a hidden item when the request's `startedAt` is before `hiddenAt` and now is within 24 h of it; a start after the hide, with no `startedAt`, or outside the window is 410. The Reading `check` endpoint (mobile marking) takes the same `startedAt`, and the content GETs take `?draftStartedAt=` so a device with such a draft can load the lesson. The client supplies these times, so this is a courtesy window, not a security boundary (the content is authored material the web bundle already ships); a late attempt only gives that learner their own review/AI of it, never broader read access. Speaking records to the server as the learner goes, so it needs no window.
- **Admin preview is read-only.** `POST /attempts` has no admin exemption: an admin opening hidden content sees a "Xem trước" bar saying the work is not submitted or counted, so previews can never reach attempt counts or Progress. Reading, Listening and Writing still keep a *draft* in the admin's own browser while they click around (those pages save locally by design); nothing reaches the server.
- **Study Mode** (Reading) of a hidden lesson stays open to a learner who has a *submitted* attempt on it (`studyable`); starting it again stays blocked.
- `access` answers a DRAFT exactly as it answers an unknown slug (to anyone but an admin), so the endpoint cannot be used to probe unreleased content. DRAFT topics are never served to learners through a mock test or the tutor either.
- Content the service cannot resolve at all (no row, no file: test data, retired lessonIds) is *unknown* and is **not** blocked, so existing behaviour for those is unchanged.
- An attempt's `lessonId` is mapped to the authored item (`LISTENING` `slug:section-n` -> `slug`; `SPEAKING` `spk-live-*` -> `spk-mock-*`).
- `GET /api/v1/content/access/:skill/:slug` (public, optional session) tells a page what this visitor may do: `{ status, readable, startable, preview, resumable, studyable, graceUntil, graceStartMarker }`. `GET /api/v1/content/hidden-reading` lists hidden Reading slugs (the web list page removes them). Both are `Cache-Control: no-store`.
- Hiding **Speaking topics** that a mock test uses makes that mock test unavailable ("broken content", as before ADM-02); hide the mock test as well, or leave the topics visible.

## 5. Admin API (ADMIN only; 401 signed out, 403 otherwise)

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/content?skill=&status=&type=&q=&page=` | `skill` default READING; `status` PUBLISHED / DRAFT / HIDDEN / ARCHIVED; `type` writing `task1|task2`, speaking `part1|part2|part3|mock`; 25 per page, title asc. Each item: `id` (the slug), `title`, `typeLabel`, `detail`, `status` + Vietnamese `statusLabel`, `canArchive`, `attempts {total, last30Days, inProgressLearners}`, `updatedAt`. The response also carries `statusTotals` for the tabs |
| POST | `/admin/content/:skill/:id/status` `{status: PUBLISHED|HIDDEN|ARCHIVED, reason?}` | returns `{item, changed, from, inProgressLearners}`; 404 `CONTENT_NOT_FOUND`; 422 `ARCHIVE_NOT_SUPPORTED` for Reading and Listening |
| POST | `/admin/content/:skill/bulk-status` `{ids (1..100, unique), status, reason?}` | one result per id; a missing id or unsupported change fails that item only; returns `{changed, unchanged, failed, results}` |

Rules in code: `:id` is the authored slug (the same reference `Attempt.lessonId` uses; speaking topics and mock tests have disjoint prefixes). Changes are **guarded writes** (`updateMany ... WHERE status IN (from-states)`; for Reading `createMany skipDuplicates` + `updateMany WHERE hidden = false`) inside one transaction with the audit row, so the call is idempotent: a repeat is `changed: false` with no second audit entry, and two admins cannot both "win". "Ẩn" on a published or archived item gives HIDDEN; on a DRAFT it changes nothing. "Hiển thị" works from every other state. A DRAFT cannot be archived (422 `DRAFT_CANNOT_ARCHIVE`): never-released content stays a 404, not a "retired" 410. The status each row is moved from is read inside the transaction; a row somebody else moved in between is reported as `CONTENT_CONFLICT` (409 single, a failed item in bulk), not as "unchanged".

Audit: `content.published` "Hiển thị nội dung cho học viên", `content.hidden` "Ẩn nội dung khỏi học viên", `content.archived` "Lưu trữ nội dung"; target type `CONTENT` ("Nội dung"), target id `SKILL:slug`, metadata `{skill, slug, title, from, to, bulk?}`, optional reason. `/admin/audit` shows the title in the "Đối tượng" column, and for a person (user target, tutor-profile target) their display name (else email) as a link to the user page.

## 6. Learner side

- **Web lists**: Listening / Writing / Speaking lists come from the API (already `PUBLISHED` only). The Reading list removes the slugs from `hidden-reading` after load (the catalogue is a bundle, so this is the only way); if the call fails nothing is removed.
- **Web start / exam / study pages** (Reading start, exam, study; Listening exam, mock-test; Writing workspace; Speaking part 1-3, mock test, examiner): a server-side `contentGate` asks the API with the visitor's cookie. Hidden and the visitor is not an admin, has no draft in progress on the server (and, for Study Mode, no finished attempt) -> within the 24 h window the page is wrapped in `LocalDraftGate`, which checks the browser's own draft storage: a draft on this device lets the learner finish and submit, with the note "Bài này vừa bị ẩn; bạn vẫn có thể hoàn thành và nộp bài đang làm"; no draft, or the window over -> a friendly "Bài này đang tạm ẩn" page (links to the list and to history). The wrapper is a UX gate: the API enforces the real rule at submit. An admin gets the page with a yellow "Xem trước — kết quả không được lưu" bar. The gate fails open on a network error (the API still refuses a new attempt).
- **Web history / review** (Reading attempt review, Listening / Speaking review, Writing submissions) is not gated; the Writing submission pages (server components) now forward the session cookie so the API recognises the learner's own history, and show the "tạm ẩn" notice (with a link to history) instead of a 404 when a hidden prompt has no server history for the visitor. The Reading paraphrase-map endpoints follow the same read rule as the lesson.
- **Mobile**: lists come from the API (hidden are absent); opening a hidden item shows "Bài này đang tạm ẩn…" (410) instead of a network error. A learner's own review keeps loading because the API returns content to someone with an attempt.
- **API clients**: 410 is mapped to the existing "not found" kind in the three web content clients, so no failure union changed.

## 7. Caching

A hide takes effect on the **next request**, with no rebuild: the API reads the state from the database on every call (nothing in the API caches content visibility); web gates and the hidden-slug call use `no-store`; the learner pages read the cookie, so Next treats them as dynamic. Documented delays: the **Arena vocabulary pool** is cached in memory for 10 minutes (`POOL_TTL_MS`), so a hidden Speaking / Listening item's words can keep appearing in Arena for up to 10 minutes; a browser tab already open on a lesson keeps working until the next request, and its attempt can still be saved and submitted.

## 8. Deferred / known gaps

- Hiding does not interrupt a learner who is mid-exam in an open tab; a draft begun before the hide can be submitted for 24 h (by design, §4). The admin confirm dialog counts only drafts the server knows (IN_PROGRESS attempts); device-only drafts cannot be counted, and the dialog says so.
- **Re-seeding** (`db:seed-listening|writing|speaking`) deletes and re-creates rows; it now reads the existing `status` and `hiddenAt` first and writes them back, so a re-seed no longer silently un-hides content. Reading overrides live in their own table and are unaffected.
- The admin list is built in memory and paged there (catalogues are tens to low hundreds of items); revisit if content grows into the thousands.
- No per-lesson note shown to learners ("tạm ẩn vì sai đáp án"); the reason is for the audit log only.
- Reading lesson *titles and detail* in the admin list come from the exported JSON; a lesson added to the web bundle appears in `/admin/content` only after `npm run reading:export`.
