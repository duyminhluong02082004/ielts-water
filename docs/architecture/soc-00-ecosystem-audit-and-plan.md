# SOC-00: Social learning, Arena and tutor marketplace (audit and plan)

**Requested by the product owner on 25/10/2026.** The brief asks for six new areas: a community, a global leaderboard, 1v1 IELTS games, a verified tutor marketplace, orders/payments/commission, and admin and moderation.

This record has three parts:
- an audit of what the codebase already gives these areas;
- the decisions made so far;
- the phased plan.

## 1. Audit: what exists and is reused

| Area | Exists today | Reused for |
|---|---|---|
| Monorepo | `apps/api` (NestJS 12, Prisma 7, Postgres), `apps/web` (Next.js 16 App Router, CSS Modules), `apps/mobile` (Expo 57) | Every new module follows the same layering: controller → service → Prisma, Zod `.strict()` request schemas, cursor pagination (`common/http/pagination.ts`), `{ error: { code, message } }` errors |
| Accounts | One account per person: httpOnly session cookie (ACC-01); `User.role` is LEARNER, TEACHER or ADMIN; `@Roles` guard (ACC-09); account deletion cascades (ACC-08) | **One account for everything.** Tutoring is a status on a tutor application, not a second account or a self-assigned role (§2.1) |
| Abuse controls | A global per-IP rate limiter in path tiers (`common/rate-limit`); a CSRF origin guard | Plus **per-user write limits** in the new services (posts, comments, votes, reports) |
| Learning data | `Attempt` and responses for all four skills, `/progress` (overview, streak, activity), PROG-03 insights | Verified achievements and study-journal drafts read this data. Nothing is self-declared |
| Notifications | NOTIF-02: `Notification` table, kinds rendered on the server, a bell on web and app, preferences | Community replies and votes, tutor application decisions, match results and orders all become notification kinds |
| Files | S3-compatible storage (MinIO in development, R2 in production), avatars (ACC-11) | Post images later. eKYC documents **do not** go into general storage (§2.3) |
| AI | Gemini through `AiService`, with grounded outputs | Not required by these modules. Arena questions are authored, not generated live |
| Realtime | **None.** Express only, no WebSocket | Arena needs it (§2.4) |
| Payments, eKYC | **None** | Adapters with clearly labelled development mocks (§2.5) |
| Admin | ADM-01 is Ready (role granting and a console shell). There is **no audit log yet** (ADM-06 is blocked) | Built in Phase 1, because moderation, tutor review and finance all need it |

## 2. Decisions

1. **Roles.** `UserRole` keeps LEARNER, TEACHER and ADMIN, and gains `MODERATOR`.
   - **Tutor permissions come from the server-managed tutor application status** (`DRAFT` → … → `APPROVED`/`SUSPENDED`/`REVOKED`), not from a role a client could set.
   - A tutor is still a learner, so no learning data, posts or match history change hands.
   - The existing `TEACHER` role means content teacher (the Reading teacher tooling). It is a different thing from marketplace tutor and stays as it is.
2. **Votes are one row per user per target.** A unique key on (user, target) makes a repeated or replayed vote an update rather than a second count. Displayed scores are recomputed from those rows inside the same transaction.
3. **Sensitive identity data (CCCD, face) never enters general tables or general storage.**
   - The tutor application stores only the eKYC provider's reference and result.
   - If raw documents ever have to be kept, they go to a separate encrypted store with a retention period, access restricted to authorised reviewers, and every access audited.
   - No eKYC result is faked. In development a mock provider is labelled as test data on every screen that shows it.
4. **Realtime for the Arena: `@nestjs/websockets` with `socket.io`.** Both are first-party for NestJS. The server is authoritative for questions, deadlines, answers and scores. This dependency is added in Phase 4, not before.
5. **Payments behind an adapter.** The interface covers initiate, webhook verify (signature checked), refund and reconcile.
   - Production needs a merchant account with a Vietnamese provider (PayOS, VNPay or MoMo); this is a product-owner decision.
   - Until then a development-only mock provider is used. In production it refuses to run. (Superseded: PAY-06 removed the payment mock; payOS is the provider and tests use a fake of their own. The identity mock remains.)
   - Money is stored as integer minor units (VND has no fraction).
   - The commission rate is stored on each order when the order is placed.
6. **No bots and no fake activity.**
   - Matchmaking only pairs real players. A practice mode with no rating exists for when no opponent is available.
   - No placeholder posts, users, reviews or statistics are shown as real.

## 3. Plan

Each phase ships as small PRs. Each PR includes its migration (additive only), its tests, and is verified in a browser.

| Phase | IDs | Delivers |
|---|---|---|
| 1. Foundation | SOC-01 | `AuditLog` (who did what, to what, why), the `MODERATOR` role, and per-user write limits. Unblocks ADM-06's purpose |
| 2. Community | SOC-01, SOC-02, SOC-03 | Posts by type (status, blog, study journal, question, resource, experience, achievement), structured tags, votes, threaded comments (depth 2), bookmarks, reports with a moderation queue, blocks, public profiles, study journals drafted from real attempts, verified achievements, notifications. Web first, then mobile |
| 3. Global leaderboard | LDR-01 | Elo rating engine (pure and unit-tested), rating history, one global board, XP ledger with anti-farming rules, streaks taken from `/progress` |
| 4. Arena | ARN-01, ARN-02, ARN-03 | Question bank (admin-managed, answers held on the server), matchmaking queue, WebSocket match engine, Quick Duel / Vocabulary Battle / Grammar Hunt, post-match learning, practice-mistakes, integrity checks |
| 5. Tutor marketplace | TUT-01, TUT-02, TUT-03 | Applications with eKYC and qualification review kept separate, the admin review queue, tutor profiles, courses, discovery, booking, reviews from completed bookings only |
| 6. Payments and commission | PAY-01, PAY-02 | Order state machine, provider adapter and webhooks (idempotent), commission ledger (append-only entries, refund adjustments), settlement status, disputes |
| 7. Hardening | | Security review (IDOR, privilege escalation, replay), performance, monitoring, backups (DEP-04), accessibility, production checklist |

## 4. Needs the product owner before launch

- **Payment provider and merchant account** (Phase 6), and whether the platform may hold funds before paying tutors out. This depends on the provider and on Vietnamese payment regulation.
- **eKYC provider** (Phase 5), and the legal basis and consent text for processing CCCD and face data under Vietnamese personal-data law.
- **Commission rate and refund policy** (Phase 6).
- **Hosting (DEP-01).** WebSockets need a host that keeps connections open; Railway does.

## 5. Traceability

This plan extends ADM-01, ADM-05, ADM-06 and NOTIF-02. It reuses ACC-01, ACC-09, ACC-11 and PROG-01..03.
