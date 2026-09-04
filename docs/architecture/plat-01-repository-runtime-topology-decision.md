# PLAT-01 — Repository / Runtime Topology Decision Record

**Status:** Decided — approved baseline for all backend, API and mobile work
**Date:** 4 September 2026
**Scope:** How IELTS Water's Web, future API and future Mobile applications are organised into repositories, and what runs as what at runtime
**Implementation status:** No implementation approval is implied by this document. It decides shape, not schedule.
**Backlog task:** `PLAT-01` (P0) in `docs/backlog/master-backlog.md`
**Upstream decisions:** `DEC-002` (repository model), `DEC-003` (database), `DEC-004` (backend stack), `DEC-005` (cross-client API) — all approved 25 August 2026 in the Notion Project Hub

---

## 1. Purpose

`PLAT-01` exists to settle one question before any backend code is written:

> Should IELTS Water be a monorepo, a set of separate repositories, or a single Next.js app that grows API routes instead of a separate backend?

Every task after it — `PLAT-02` (contract and ID strategy), `BE-01` (backend stack and dev environment), `BE-02` (core data model), `DEP-01` (staging), `MOB-02` (cross-device compatibility review) — reads its answer as a given. Deciding it late means paying for the restructure with real code already in the wrong place.

This record exists so the question is not reopened without new evidence, and so a reader who was not in the discussion can see what was chosen, what was rejected, and what was deliberately left open.

---

## 2. Decision

**IELTS Water uses a staged monorepo.**

One Git repository holds the Web application, the future API application and the future Mobile application as independent applications under `apps/`. Code is shared between them only through explicit packages under `packages/`, and only when it is genuinely shared.

"Staged" is load-bearing. The repository is *not* converted into a full workspace on the day this decision is recorded. The `apps/*` boundary already exists; the tooling that makes it a real workspace is introduced in the order the work actually needs it, so that no stage exists purely in anticipation of a later one. Section 6 defines the stages.

---

## 3. Options considered

### 3.1 Multi-repo — rejected

Separate repositories for Web, API and Mobile.

Rejected because the coordination cost lands on exactly the wrong team. A cross-cutting change — an endpoint's response shape, a new field on a vocabulary record — becomes several pull requests across several repositories with no single reviewable diff and no single point in history where the change is complete. For a two-person team the contract drift that produces is a larger, more likely risk than anything multi-repo isolation buys back.

The usual argument for multi-repo is independent deploy cadence and independent access control. Neither applies here: both applications will be deployed by the same two people, and there is no third party who should see one and not the other.

### 3.2 Next.js API routes only — rejected

Keep one Next.js application and grow `app/api/*` route handlers instead of a separate backend service.

This is the cheapest option today and the most expensive later. It is rejected because it conflicts directly with `DEC-005`: Web and Mobile are to be **peer clients of the same backend**, and a backend that lives inside the Web app's runtime makes the Web app privileged by construction. A future native client would then either depend on Next.js internals or force the backend to be extracted under deadline — which is the restructure `PLAT-01` exists to avoid.

It is also incompatible with `DEC-004` (NestJS modular monolith) and would make `BE-02`'s data model and `ACC-09`'s authorization boundary live inside a framework whose primary job is rendering.

Rejecting this does not mean Next.js route handlers are banned. They remain legitimate for concerns that are genuinely Web-only — see §7.3.

### 3.3 Staged monorepo — chosen

See §2. The reasoning is in §4.

---

## 4. Why

- **One reviewable history.** A change that touches a wire contract and both sides of it is one commit and one diff. Nothing has to be kept in sync by memory.
- **The `apps/*` boundary gives ownership without repository overhead.** Two people can work in parallel on `apps/web` and `apps/api` with the same clarity a second repository would give, and without the second repository.
- **It matches where the code already is.** The repository already has `apps/web`. The chosen shape is the one the tree is already growing into, not a migration away from it.
- **`DEC-005` is enforceable rather than aspirational.** Web and Mobile can only be genuine peers if the API is a sibling of the Web app, not a subdirectory of it.
- **Shared contracts have somewhere honest to live.** `PLAT-02` needs a home for wire schemas that is neither "inside Web" nor "duplicated". `packages/` is that home.

The cost accepted in exchange: the repository root, the workspace configuration, the shared packages and (later) database migrations are shared surfaces where two people's work can collide. This is a workflow concern, managed by branch discipline, and was explicitly judged not to be a reason to split repositories.

---

## 5. Runtime topology

The repository shape and the runtime shape are different questions. One repository does **not** mean one deployed process.

| Application | Runtime | Deployed as | Talks to |
|---|---|---|---|
| `apps/web` | Next.js (React, server + client rendering) | Its own deployment unit | `apps/api` over HTTP |
| `apps/api` | Node.js + NestJS, modular monolith, Express adapter (`DEC-004`) | Its own deployment unit | PostgreSQL (`DEC-003`) |
| `apps/mobile` (future) | Not decided — see `J. Mobile & Cross-device` in the backlog | Its own deployment unit | `apps/api` over HTTP |

Rules this locks in:

1. **`apps/api` is the authority for identity and authorization semantics** (`DEC-005`). The Web app does not decide who a user is or what they may do; it asks.
2. **The only runtime coupling between applications is HTTP under `/api/v1`.** No shared process, no shared in-memory state, no direct database access from `apps/web`.
3. **PostgreSQL is reachable only from `apps/api`** (`DEC-003`). It is the canonical system of record for user-owned data; Git-authored lesson content and binary assets are explicitly not forced into it.
4. **Deployment units stay independent.** A monorepo commit may change both applications; it does not require them to ship together, and nothing in this decision creates such a requirement.

---

## 6. Staged migration plan

The current repository is a single Next.js application at `apps/web` with its own `package.json` and `package-lock.json`. There is no root `package.json` and no workspace configuration. Package manager is npm.

Each stage below is independently useful and independently verifiable. **No stage may be started because a later stage will need it** — each is triggered by real work.

### Stage 0 — today (no action)

`apps/web` stands alone. The `apps/*` directory shape already reflects the target and needs no change to be correct.

### Stage 1 — workspace root

**Trigger:** the first time a second application or a shared package is actually created (in practice, the start of `BE-01`).

Add a root `package.json` declaring npm workspaces over `apps/*` and `packages/*`. This is the highest-risk stage in the plan and the one most likely to be underestimated: hoisting moves `node_modules` to the root and changes module resolution for the existing Web app, which Next.js and Turbopack are sensitive to.

Definition of done for this stage: `npm run build`, `npx tsc --noEmit` and `npx eslint` all still pass from a clean install for `apps/web`, and the dev server still serves every existing route. If they do not, the stage is not done — it is not acceptable to leave the Web app degraded in order to reach a later stage sooner.

### Stage 2 — bootstrap `apps/api`

**Trigger:** `BE-01`.

`apps/api` is created as a NestJS modular monolith per `DEC-004`, with its own dev environment and its own PostgreSQL connection per `DEC-003`. It is bootstrapped **independently of the Web app** — it does not import from `apps/web`, and `apps/web` does not import from it.

Production hosting is deliberately not decided here; that belongs to `DEP-01`.

### Stage 3 — `packages/contracts`

**Trigger:** the first endpoint that a client actually calls — `PLAT-02` defines the conventions, `BE-03` produces the first real consumer.

A shared package holding the Zod schemas for wire contracts under `/api/v1` (`DEC-005`), consumed by `apps/api` for DTO/validation and by `apps/web` for typed client calls.

The admission rule for this package is strict, and is the single easiest thing to get wrong in a monorepo:

> **A type belongs in `packages/contracts` only if it crosses the network boundary.**

Web-internal types do not qualify, however convenient it would be. Concretely, the types in `apps/web/src/types/readingStudy.types.ts` — `SavedLexiconItem`, `ManualLexiconSelection`, `LexiconEntry` and their neighbours — are **not** automatically wire contracts. They are the browser's local-storage shapes. `VOC-04` and `BE-04` decide, per type, which parts of them become wire contracts; until then they stay in `apps/web`. `VOC-03` is the audit that informs that split and remains a prerequisite of `VOC-04` for exactly this reason.

### Stage 4 — `apps/mobile`

**Trigger:** a decision to build a native client. Explicitly not near-term.

Slots into `apps/` as a peer of `apps/web` with no change to this topology. That is the property this decision is buying.

---

## 7. Boundaries this sets

### 7.1 What may go in `packages/`

- Wire contracts (`packages/contracts`) — Stage 3.
- Content or configuration genuinely consumed by more than one application, once such a thing exists.

Nothing else, and nothing pre-emptively. A package created before it has two real consumers is a liability: it fixes an interface before anyone knows what the interface should be.

### 7.2 What must not cross the boundary

- `apps/web` must not import from `apps/api`, or vice versa. They communicate over HTTP.
- `apps/web` must not reach PostgreSQL.
- Web-internal React, DOM, CSS-module and local-storage types must not appear in `packages/`.

### 7.3 What Next.js route handlers may still do

Rejecting "API routes only" as an architecture does not ban route handlers. They remain appropriate for concerns that are genuinely Web-runtime-only and would not be meaningful to a Mobile client — for example a same-origin proxy or a cookie-shaped session detail that exists to serve the browser specifically.

The test: *would a native client need this endpoint?* If yes, it belongs in `apps/api`.

---

## 8. What this decision does not decide

Named explicitly so they are not read into it:

- **Production hosting and deployment architecture** — `DEP-01`, deliberately deferred out of `BE-01`.
- **Auth transport details for Web vs. Mobile** (cookie, header, token lifetime) — `ACC-01`, reviewed by `MOB-02`.
- **The ORM.** `DEC-003` decides PostgreSQL as the canonical system of record. Prisma is recorded there as the current *preference*, not a decision, and may be replaced without reopening this record.
- **The core data model** — `BE-02`.
- **Request/response conventions, entity-ID strategy and versioning mechanics** — `PLAT-02`. This record fixes only that the API is versioned REST under `/api/v1` with shared Zod contracts, per `DEC-005`.
- **Mobile technology and timing** — still deferred; see the backlog's Mobile section.

**Standing clarification, restated from the backlog:** developing on Windows does not conflict with a future iOS client. Native iOS build and signing tooling may eventually need macOS, but that is future tooling, not a present architectural blocker, and nothing in this record forecloses it.

---

## 9. Revisit triggers

This decision should be reopened only if one of these becomes true:

- A third party needs access to one application but must not see the other.
- The two applications develop genuinely independent release cadences that the shared history obstructs in practice — not in theory.
- The workspace root becomes a repeated source of merge pain that branch discipline demonstrably fails to contain.

Number of branches alone is not a trigger. It was considered during `DEC-002` and judged a workflow concern rather than an architectural one.

---

## 10. Consequences for downstream tasks

| Task | What it may now assume |
|---|---|
| `PLAT-02` | A single repository with a `packages/` home for shared contracts; versioned REST under `/api/v1`; Web and Mobile as peer clients |
| `BE-01` | `apps/api` is a sibling of `apps/web` in the same repository; NestJS modular monolith on Node + TypeScript; PostgreSQL. Hosting stays out of scope |
| `BE-02` | The data model lives in `apps/api` and is reachable only through it |
| `BE-04` | The local→backend migration crosses an HTTP boundary, not a process boundary |
| `VOC-04` | Vocabulary sync is an `/api/v1` concern; which of today's local-storage shapes become wire contracts is `VOC-03`'s question, not an assumption |
| `DEP-01` | Two independently deployable units, from one repository |
| `MOB-02` | A future native client is a peer of Web against the same API, requiring no topology change |
| `DEP-03` | CI runs per application; the workspace root arrives at Stage 1, so CI written before that must not assume it |

---

## 11. Traceability

| Source | Content |
|---|---|
| `DEC-002` (approved 25 Aug 2026) | Staged monorepo; `apps/*` independent applications; shared contracts/content in a shared package when genuinely needed |
| `DEC-003` (approved 25 Aug 2026) | PostgreSQL as canonical system of record; Prisma as current ORM preference |
| `DEC-004` (approved 25 Aug 2026) | Node.js + TypeScript + NestJS modular monolith, Express adapter |
| `DEC-005` (approved 25 Aug 2026) | Versioned REST under `/api/v1`, shared Zod wire contracts, Web and Mobile as peer clients |
| `docs/backlog/master-backlog.md` | `PLAT-01`, `PLAT-02`, `BE-01`, `DEP-01`, `MOB-02`, Section 10 (Deferred Product / Architecture Decisions) |
| `docs/product/product-architecture-v1-decision-record.md` | Product-level architecture baseline this record sits under |

This record is the repository-side statement of `DEC-002` and its three companion decisions. Where the two ever disagree, the Notion decision pages hold the approval and this record holds the operational detail; a conflict means one of them is stale and should be resolved, not worked around.
