# IELTS Water — Product Architecture V1 Decision Record

**Status:** Approved baseline for current product direction
**Date:** 17 August 2026
**Scope:** Product architecture, information architecture, UI/UX direction, future scalability
**Implementation status:** No implementation approval is implied by this document.

---

## 1. Purpose

This document records the current product and UI/UX architecture decisions for IELTS Water.

Its purpose is to:

* preserve the reasoning behind major product decisions;
* prevent future redesign work from reopening already-settled questions without evidence;
* distinguish decisions that are locked from decisions intentionally deferred;
* guide owner and partner work;
* protect the Reading core from unnecessary redesign or architectural regression;
* keep future backend and mobile development possible without over-engineering the current frontend.

The main product decision principle is:

> **IELTS Water should prefer solutions that are logically coherent, reflect the real state of the product, and clearly improve the learner experience.**

Visual novelty, complexity, or feature quantity alone are not sufficient reasons to add or redesign something.

---

# 2. Product Positioning

IELTS Water is not intended to be only an IELTS test website.

Its strongest current value is the depth of learning support available after and during Reading practice.

The product should differentiate through:

* teacher-quality explanations;
* evidence-linked learning;
* paragraph understanding;
* sentence-level support;
* vocabulary support;
* bilingual language help;
* meaningful review after answering.

The core product philosophy is:

> **Do not only tell learners whether an answer is right or wrong. Help them understand why.**

Reading is currently the most mature implementation of this philosophy.

Listening, Writing, Speaking, Vocabulary, Progress, and other future areas should eventually extend the same learning philosophy rather than becoming unrelated feature collections.

---

# 3. Product Truth Principle

The UI must reflect the actual capabilities of the product.

Therefore:

* no dead navigation links;
* no clickable routes that do not exist;
* no fake learner statistics;
* no fake progress charts;
* no placeholder analytics presented as real;
* no homepage promises for features that are not usable;
* no feature should appear mature merely because its UI exists.

Future functionality may be communicated as future functionality, but it must not behave like an available destination.

---

# 4. Product Architecture V1

The long-term architecture is based around three concepts:

## 4.1 Skill learning

* Reading
* Listening
* Writing
* Speaking

Reading is currently the only mature skill.

Other skills are future product horizons.

## 4.2 Personal learning

* Vocabulary
* Progress

These surfaces aggregate learning across individual lessons and eventually across skills.

## 4.3 Account

* Profile
* Settings
* Account-related actions

These belong under an avatar/account menu rather than the primary learning navigation.

---

# 5. High-Level Sitemap

## Current / immediate product

```text
Home
│
└── Reading
    ├── Lesson Discovery
    ├── Lesson Start / Scope Selection
    ├── Study
    ├── Practice
    ├── Strict Exam
    └── Review
```

## Near-future architecture

```text
Home
│
├── Reading
├── Vocabulary
├── Progress
│
└── Future Skills
    ├── Listening
    ├── Writing
    └── Speaking
```

## Mature product direction

```text
Home

Skills
├── Reading
├── Listening
├── Writing
└── Speaking

Personal Learning
├── Vocabulary
└── Progress

Assessment
└── Tests / Mock Tests
    [only when this becomes a distinct and useful learner job]

Account
└── Avatar Menu
    ├── Profile
    ├── Settings
    └── Sign out
```

---

# 6. Navigation

The preferred long-term navigation model is **direct skill navigation**.

Example mature desktop navigation:

```text
IELTS Water
Reading
Listening
Writing
Speaking
Vocabulary
Progress
Avatar
```

However, navigation is populated incrementally.

## Navigation rule

> **A destination enters the navigation only when it is real and usable.**

Therefore, current navigation must not contain dead routes for future skills.

Future skills may be introduced on the Home page as upcoming functionality, but navigation itself should remain functional.

### Practice

Practice is not a global navigation destination.

It is a mode inside a skill.

The same principle applies to:

* Study;
* Exam;
* Review.

---

# 7. Home vs Dashboard

IELTS Water will use **one adaptive Home page** for the foreseeable future.

Do not create separate:

* Home;
* Dashboard;
* My Learning

pages while the product does not yet have enough account-level and cross-skill functionality to justify them.

## Possible Home states

### New learner

Prioritize:

* what IELTS Water is;
* what the learner can currently do;
* a clear Reading starting point.

### Returning learner with resumable work

Prioritize:

* Continue Learning;
* active Reading draft;
* clear Resume action.

### Returning learner without an active draft

Future iterations may prioritize:

* recent activity;
* next useful action;
* recent completed learning.

This third state does not need to be fully designed yet.

---

# 8. Reading

The current Reading discovery architecture is considered a product asset.

Its underlying functionality should be preserved, including:

* search;
* filters;
* learner status;
* question-type filtering;
* topic filtering;
* sorting;
* draft/resume behavior.

The redesign should primarily improve:

* visual hierarchy;
* readability;
* card hierarchy;
* responsive behavior;
* clarity;
* consistency with the future design system.

Do not rewrite Reading discovery logic merely to achieve a visual redesign.

---

# 9. Study, Practice, Exam and Review

These modes have different learner goals and therefore do not need identical navigation chrome.

IELTS Water should use **contextual shell variants**.

## Standard product shell

Used for surfaces such as:

* Home;
* Reading discovery;
* Vocabulary;
* Progress.

## Learning shell

Used for Study.

The interface should support orientation and leaving the lesson without adding unnecessary global distractions.

## Focused Practice shell

Used for Practice.

The interface should prioritize:

* passage;
* questions;
* timer where relevant;
* Assist;
* annotation;
* submission.

## Assessment shell

Used for Strict Exam.

It should be the most focused and minimal shell.

Do not introduce learning assistance into Strict Exam.

## Review shell

Used for post-attempt learning and evidence review.

### Important principle

> **Shared shell architecture does not mean identical visible navigation on every route.**

---

# 10. Reading Core Protection

UI redesign work must not casually change:

* scoring;
* timing;
* submission behavior;
* draft integrity;
* answer persistence;
* Assist economy;
* Assist Credits;
* Review integrity;
* attempt history;
* storage schemas.

Large Reading orchestrator components require owner review even when a proposed change appears visually small.

---

# 11. Vocabulary

Vocabulary is approved as a future top-level personal-learning destination.

## Navigation label

**Vocabulary**

This is preferred over using `My Lexicon` as the global navigation label.

## Core product value

The Vocabulary destination should allow learners to access saved language **across lessons**, rather than only inside the lesson where it was encountered.

Potential sources may include:

* Teacher Lexicon;
* Manual Selection;
* other learner-saved vocabulary sources supported by the modern architecture.

## Important constraint

The old partner implementation must not be reused as the data architecture.

Any Vocabulary implementation must be built cleanly against modern `main`.

---

# 12. Vocabulary Decisions Intentionally Deferred

The following are not yet locked:

### Page title

Candidates include:

* My Vocabulary
* Vocabulary Vault
* My Vocabulary Vault

### Initial functionality

Possible features include:

* Browse
* Search
* Filter
* Review
* Flip cards
* Quiz
* Battle Quiz-inspired activities
* Anki export

Not all of these need to ship in the first Vocabulary milestone.

### Data architecture

Before implementation, audit:

* vocabulary identity;
* duplicate handling;
* cross-lesson aggregation;
* source preservation;
* review status;
* Teacher Lexicon vs Manual Selection data shapes;
* storage adapters;
* future backend synchronization.

Do not assume that the current local data model already supports every cross-lesson requirement without changes.

---

# 13. Progress

Progress is approved as the future umbrella destination for:

* attempt history;
* performance;
* learning history;
* useful analytics;
* possibly vocabulary progress;
* future recommendations.

Separate global destinations for:

* Attempts;
* History;
* Recommendations

are not currently necessary.

## Progress rule

> **Do not ship Progress merely because the route has been designed.**

Progress should only become a real destination once it can provide meaningful information based on real learner data.

Do not create:

* fake charts;
* placeholder metrics;
* permanently locked skill tabs simply to make the page look complete.

---

# 14. Tests / Mock Tests

A global Tests or Mock Tests destination is deferred.

Its creation should not depend on an arbitrary number of completed skills.

Instead, create it when it serves a distinct learner job that the individual skill pages cannot already serve well.

A true full IELTS mock experience should eventually reflect the actual multi-skill exam experience.

---

# 15. Profile / Account / Settings

Profile and Settings are not primary learning destinations.

When real authentication exists, use an avatar/account menu containing appropriate account actions.

Learning history should primarily belong to Progress rather than Profile.

Do not show a fake or non-functional Sign In control merely for visual completeness.

---

# 16. Mobile Direction

Mobile usability must be considered during current frontend work.

However:

> **A dedicated mobile application is not a current implementation priority.**

Current frontend decisions should avoid making a future mobile application unnecessarily difficult.

## Current known mobile UX issue

Practice/Exam currently creates excessive navigation friction because the learner may need to move through a large passage before reaching useful question navigation.

This is considered a real UX problem.

## Solution not yet locked

Possible solutions may include:

* tabs;
* question drawer;
* sticky navigator;
* bottom navigation control;
* mobile passage/question switcher;
* another tested interaction.

Do not implement one automatically without prototyping and evaluating the learner experience.

---

# 17. Future Web + Mobile Architecture

The long-term expectation is that web and mobile clients can share one backend.

Conceptually:

```text
Web Client
      \
       → IELTS Water API / Backend
      /
Mobile Client
```

Shared backend responsibilities may eventually include:

* authentication;
* learner accounts;
* attempts;
* drafts;
* progress;
* vocabulary;
* learning history;
* content;
* analytics.

The mobile application does not need to reuse the exact web UI code.

It should reuse the same product domain and backend contracts.

---

# 18. Frontend Rules for Future Backend Compatibility

Current frontend work should not make future backend/API migration harder.

Prefer:

* stable IDs;
* structured serializable data;
* storage/service abstractions;
* separation of UI and persistence;
* separation of business rules and components;
* lesson/question/attempt identity independent from browser URLs.

Avoid new components that directly own complex `localStorage` behavior.

Preferred conceptual structure:

```text
UI
↓
Application / Service Layer
↓
Storage or API Layer
```

rather than:

```text
UI Component
↓
Direct localStorage access
↓
Business logic
```

Local storage remains acceptable for the current MVP when properly abstracted.

---

# 19. Design System Direction

A shared design foundation should be created before major visual expansion.

Potential shared tokens include:

* typography;
* type scale;
* spacing;
* radius;
* semantic colors;
* surface colors;
* borders;
* elevation.

Existing values should be audited and normalized.

Do not simply convert every existing value into an official token.

## Current broad visual direction

IELTS Water should feel:

* calm;
* precise;
* trustworthy;
* encouraging;
* focused;
* modern without being noisy.

The visual identity should avoid feeling like:

* a generic admin dashboard;
* a casino or excessive gamification app;
* a noisy commercial landing page;
* a sterile corporate SaaS interface.

Teal/cyan remains a reasonable starting direction because it fits the Water identity and existing product continuity.

Exact palette details are not locked.

---

# 20. UI Language

No global localization migration should be performed now.

No EN/VI toggle infrastructure should be created during the current redesign.

The final balance between English system chrome and Vietnamese learner support remains intentionally deferred.

Current broad direction:

* IELTS terminology may remain English;
* skill and mode terminology may remain English where natural;
* explanatory learning support may use Vietnamese;
* vocabulary meanings and language assistance may use Vietnamese.

Exact generic button language is not yet locked.

---

# 21. Partner Contribution Policy

Partner branches remain:

> **visual/product prototypes and historical references, not implementation bases.**

Do not merge partner work wholesale.

Useful ideas should be recreated cleanly on modern `main`.

## Generally partner-safe after architecture approval

Examples:

* homepage presentational sections;
* reusable approved cards;
* empty states;
* loading states;
* isolated responsive styling;
* Vocabulary presentation after the owner defines the data boundary.

## Owner/core protected areas

Examples:

* Reading state;
* scoring;
* timer;
* submission;
* attempt persistence;
* Assist economy;
* storage schemas;
* Review integrity;
* large Study/Exam orchestrators.

Global design tokens also require owner-level direction before partner implementation because they become a system-wide contract.

---

# 22. Explicitly Deferred Decisions

The following decisions should remain open until sufficient evidence or implementation timing exists:

1. Exact adaptive Home layout.
2. Returning learner Home behavior when there is history but no active draft.
3. Vocabulary page title.
4. Initial Vocabulary Browse/Review/Quiz scope.
5. Vocabulary cross-lesson data architecture.
6. Exact Study shell chrome.
7. Exact Practice shell chrome.
8. Exact Exam shell chrome.
9. Exact Review shell chrome.
10. Exact mobile Practice interaction.
11. Exact UI language policy.
12. Exact design palette and semantic accent colors.
13. Quiz/Battle Quiz visual branding.
14. Exact Progress metrics.
15. Progress visualization strategy.
16. Backend framework.
17. Database technology.
18. Authentication provider.
19. Deployment architecture.
20. Dedicated mobile technology.

These are **deliberately deferred**, not forgotten.

---

# 23. Revisit Triggers

A deferred decision should normally be reopened only when one of the following happens:

* implementation of the relevant milestone is approaching;
* user testing exposes a real problem;
* new product functionality changes the original assumptions;
* backend/data requirements require a decision;
* mobile requirements require a decision;
* partner work depends on the decision;
* current architecture creates measurable UX friction;
* technical evidence shows the existing direction is unsuitable.

Do not reopen decisions merely because another visually interesting alternative appears.

---

# 24. Immediate Product Priorities

Current priority order:

1. Product architecture and UI direction — sufficiently clear for V1.
2. Formal 14-week owner + partner roadmap.
3. Product/design foundation.
4. Global shell integrity.
5. Homepage redesign.
6. Reading landing/card presentation refinement.
7. Clean Vocabulary destination.
8. Study visual refinement.
9. Practice/Exam mobile UX refinement.
10. Review refinement.
11. Useful Progress when sufficient real data exists.
12. Backend/data/account architecture and deployment must enter the internship roadmap rather than being indefinitely displaced by frontend polish.
13. Additional Reading content and broader four-skill expansion afterward according to roadmap priorities.

---

# 25. Development Workflow

Preferred IELTS Water milestone workflow:

```text
Architecture
↓
Roadmap
↓
Milestone
↓
Audit
↓
Plan
↓
Implement
↓
QA
↓
Owner Review
↓
Merge
↓
Evidence
```

Git convention:

> **1 branch = 1 coherent deliverable or milestone, with multiple atomic commits inside.**

After merge, feature branches should normally remain preserved locally and remotely as historical evidence of incremental internship development.

---

# 26. Current Decision

**Product Architecture V1 is considered sufficiently clear and CLOSED FOR NOW.**

This does not mean every visual or technical decision has been made.

It means there is enough architectural clarity to stop broad redesign exploration and begin planning concrete work.

The next major deliverable should be:

> **The official IELTS Water 14-week roadmap for the owner and partner.**

The roadmap should define:

* weekly objectives;
* owner responsibilities;
* partner responsibilities;
* safe parallel work;
* protected core areas;
* deliverables;
* acceptance criteria;
* QA expectations;
* merge boundaries;
* backend/deployment work;
* thesis/internship evidence.

Deferred decisions in this document should be revisited only when their relevant milestone requires them.
