# WRT-01 — Writing MVP Specification

**Status:** Decided — the six product calls in §9 were settled 11 September 2026 by the project member holding `WRT-01`; `WRT-02` is unblocked
**Date:** 11 September 2026
**Scope:** What the first shippable IELTS Writing module is, what it deliberately is not, how prompts are classified, and how the IELTS assessment criteria are used without pretending to grade
**Implementation status:** No implementation approval is implied. This is the planning deliverable `WRT-02` through `WRT-06` build against.
**Backlog task:** `WRT-01` (P1) — root gate of `WRT-02` → `WRT-03` → `WRT-04` → `WRT-05` → `WRT-06`
**Sits under:** `docs/product/product-architecture-v1-decision-record.md` (Product Truth Principle, shell taxonomy)

---

## 1. Purpose

Reading exists. Writing is the second skill, and it is different in one way that shapes everything below: **a Reading answer can be checked; an essay cannot — not by this product, not honestly.**

Every downstream Writing task already encodes that constraint — `WRT-04` says the four IELTS criteria are shown "as a descriptive framework (never a fake numeric auto-score)", `WRT-05` limits signals to the "genuinely objective/repeatable", `WRT-06` phrases advisories as *"You may want to review…"*, and Section 9 of the backlog isolates automated band scoring as explicitly future. `AI-01` is gated on a concrete use case that does not yet exist.

This document does not relitigate any of that. It decides the three things the backlog left open: the scope line, the prompt taxonomy, and what "rubric as framework" concretely means in content.

---

## 2. What the MVP is

**A place to practise IELTS Writing under real conditions, keep what you wrote, and review it against what examiners actually look for — without the product pretending to be the examiner.**

A learner can:

1. pick a prompt, knowing its task type and what kind of answer it demands;
2. write it in a workspace with the real time limit and a live word count;
3. never lose a draft — local-first autosave, same pattern Reading uses;
4. submit, then see the essay beside the four IELTS criteria explained in plain Vietnamese, with self-check questions per criterion and prompt-specific guidance on what a full answer to *this* prompt needed;
5. see the objective facts about what they wrote — words, time, paragraphs, repeated phrases;
6. write their own review notes and keep every submission in a history.

What the learner does **not** get, on purpose: a band score, a grade, a "your essay is a 6.5", an AI rewrite, or a teacher's comment. The last two are real future capabilities (`AI-03`, `TCH-04`); the first three are things the product cannot truthfully provide and therefore must not fake.

---

## 3. Scope

### 3.1 Required — the MVP line

| Capability | Task | Notes |
|---|---|---|
| Task 2 essays | `WRT-02`, `WRT-03` | The centre of the module. Task 2 is two-thirds of the IELTS Writing band and identical across Academic and General Training |
| Task 1 Academic, **data-renderable types only** | `WRT-02`, `WRT-03` | Line graph, bar chart, table. The chart is rendered from authored data, not an image — see §5.2 |
| Prompt library, authored as data | `WRT-02` | 4–6 Task 2 covering every category in §5.1; 2–3 Task 1 |
| Writing workspace | `WRT-03` | Editor, timer, live word count, prompt panel, local-first drafts |
| Timed and untimed | `WRT-03` | Timed = real IELTS limits (§4). Untimed = same workspace, no clock |
| Submit → Review → History | `WRT-04` | Essay, rubric framework, self-review notes, past submissions |
| Objective signals | `WRT-05` | Word count, time spent, paragraph count, repeated words/phrases. Nothing that requires judgement |

### 3.2 Stretch — after the MVP line

| Capability | Task | Why it waits |
|---|---|---|
| Heuristic advisories | `WRT-06` (P2) | Prompt-coverage and structure hints are judgement-adjacent; ship the objective layer first and see what learners actually miss |
| Task 1: pie chart, process diagram, map, mixed charts | later `WRT-02` batch | Process and map need real illustrations; pie is easy but adds nothing the bar chart does not teach first |
| Backend persistence | `WRT-07` | Blocked on `ACC-01` + `BE-03` regardless |
| Revision / compare drafts | `WRT-08` (P3) | Stretch by backlog decision |
| Teacher review surface | `WRT-09`, `TCH-04` | Later by backlog decision |

### 3.3 Out — and why it must stay out

| Not in scope | Reason |
|---|---|
| Any band score, numeric or lettered | Product Truth Principle: *no fake learner statistics*. The product cannot assess an essay and must not display anything that looks like it did |
| AI feedback, rewrite, or scoring | `AI-01` is gated on a concrete use case; none exists. Not a dependency of any `WRT-*` task |
| General Training Task 1 (letters) | Reading is Academic-only; keeping Writing Academic-only keeps the product coherent. Revisit only if GT becomes a product decision — see §9 |
| Model essays | Content cost is high, provenance risk is real (`CNT-01`), and a model answer invites copying rather than practice. The MVP ships a **structure outline** per prompt instead — §6.3 |
| Speaking-style human interaction | Different module |

---

## 4. The conditions that must be real

The workspace reproduces the actual test, because a Writing practice that lets a learner take 90 minutes for a 250-word essay is teaching the wrong thing.

| | Task 1 | Task 2 |
|---|---|---|
| Recommended time | 20 min | 40 min |
| Minimum words | 150 | 250 |
| Share of Writing band | one third | two thirds |
| Criteria | TA · CC · LR · GRA | TR · CC · LR · GRA |

- **Timed mode** enforces the limit visually and records overrun; it does not block writing at 0:00. The learner sees they went over. That is the signal.
- **Word count** is live and shown against the minimum. Below-minimum at submit is flagged as a fact, not as a failure.
- **Untimed mode** exists because a learner drafting an approach is a different activity from a learner sitting a mock. Both are legitimate; the product labels which one a submission was.

---

## 5. Prompt taxonomy

Every prompt carries exactly one category. The category is not decoration — it drives which self-check questions the Review shows (§6.2) and which structure outline the prompt ships with (§6.3).

### 5.1 Task 2

| Category | What the question asks | Shape of a full answer |
|---|---|---|
| `OPINION` | *To what extent do you agree or disagree?* | A clear position, held throughout, supported |
| `DISCUSSION` | *Discuss both views and give your own opinion* | Both views represented fairly **and** the writer's own — three things, not two |
| `PROBLEM_SOLUTION` | *What are the causes / problems, and what can be done?* | Problem(s) identified, solution(s) matched to them, not a list of each |
| `ADVANTAGE_DISADVANTAGE` | *Do the advantages outweigh the disadvantages?* or *What are the advantages and disadvantages?* | The two variants demand different things: the first needs a verdict, the second does not. The prompt data says which |
| `TWO_PART` | Two direct questions in one prompt | Both answered, visibly. Missing one is the single most common Task Response failure |

The MVP library covers **every** category at least once. A learner should meet each shape before sitting the real test.

### 5.2 Task 1 Academic

| Category | MVP | Render |
|---|---|---|
| `LINE_GRAPH` | required | from authored series data |
| `BAR_CHART` | required | from authored series data |
| `TABLE` | required | from authored rows |
| `PIE_CHART` | stretch | from authored data, trivial once bar exists |
| `PROCESS` | stretch | needs an authored illustration |
| `MAP` | stretch | needs an authored illustration |
| `MIXED` | stretch | composition of the above |

**Charts are data, not images.** A prompt declares its series; the workspace renders the chart. This is the Reading principle — lessons are data that flow through adapters into reusable UI — applied to Writing, and it settles three things at once: no image licensing question (`CNT-01`), no asset pipeline (`LST-06` territory), and the chart is guaranteed to match the prompt text because both come from the same object.

### 5.3 Difficulty and topic

Prompts also carry a `topic` (Education, Environment, Technology, Health, Society, Work, Cities — the IELTS staples) and a `difficulty` expressed as a band range, exactly as Reading lessons do (`"Band 6.0-7.0"`). Neither is a category; both are filters.

---

## 6. Rubric as framework — what that means in content

This is the decision the backlog phrase "rubric-as-framework content approach" was pointing at, so it is spelled out.

### 6.1 The principle

The four public IELTS criteria are what examiners use. They are also, read carefully, an excellent description of what a good essay does. The MVP uses them as **the second** — a lens the learner reads their own essay through — and never as the first.

Concretely, on the Review screen the learner sees their essay and, beside it, the four criteria. For each criterion, three layers of content, all authored, all in Vietnamese:

### 6.2 Per criterion — generic layer

Shipped once, shared by every prompt of that task type.

1. **What examiners look for**, in plain language. Not the official descriptor text — a translation of its meaning into something a Band 6 learner can act on. *"Coherence: người đọc có theo được mạch ý mà không phải đọc lại không?"*
2. **Self-check questions** — 3 to 5 per criterion, answerable yes/no by re-reading one's own essay. These are the working core of the framework:
   - TR: *Bạn có nêu quan điểm rõ ràng ngay từ mở bài không? Quan điểm đó có giữ nguyên tới kết bài không?*
   - CC: *Mỗi đoạn thân bài có đúng một ý chính không? Câu đầu đoạn có nói ý đó là gì không?*
   - LR: *Có từ nào bạn dùng lặp lại quá ba lần không?* (this one is backed by a `WRT-05` objective signal)
   - GRA: *Bạn có câu nào dài hơn ba dòng không? Đọc lại câu đó — có hiểu ngay không?*
3. **What the band descriptors distinguish** — one short paragraph per criterion on what separates a 5 from a 6 from a 7, phrased as observable features of the essay, not as a scale to place oneself on. The learner is told what "higher" looks like; the product never tells them where they are.

### 6.3 Per prompt — specific layer

Authored with the prompt, because *"fully addresses the task"* means something different for every prompt.

1. **Task requirement checklist** — what this specific prompt demands, derived from its category. A `TWO_PART` prompt lists both questions; a `DISCUSSION` prompt lists *view A, view B, your view*; an `ADVANTAGE_DISADVANTAGE` prompt says whether a verdict is required.
2. **Structure outline** — a suggested paragraph plan with the *function* of each paragraph, not its content. *"Đoạn 2: quan điểm thứ nhất + lý do + ví dụ."* This replaces the model essay (§3.3): it teaches the shape without handing over the words.
3. **Key ideas** — 3–4 angles a strong answer might take, deliberately incomplete, so the learner still has to think.
4. For Task 1: **key features** — the two or three things in the data an examiner expects to be mentioned (the peak, the crossover, the overall trend). This is the Task 1 equivalent of "did you answer both parts".

### 6.4 What the framework never does

- Never assigns a number, letter, or band to the learner's essay.
- Never says *"you failed"*, *"you missed"*, *"weak"*. Self-check questions ask; they do not judge. `WRT-06` advisories, when they come, say *"You may want to review…"*. This is a content rule, not just a tone preference: a wrong judgement from a product that cannot actually read the essay is worse than no judgement.
- Never presents an objective signal (`WRT-05`) as an assessment. *"Bạn viết 231 từ"* is a fact. *"Bài quá ngắn"* is a verdict. The Review shows the first.

---

## 7. Prompt data shape

Authored as data, like a Reading lesson, so `WRT-02` adds prompts by adding files and `WRT-03` renders any of them. Shape, not code — the exact TypeScript is `WRT-02`'s.

```text
WritingPrompt
  id                      authored slug — "wrt-t2-opinion-remote-work"
                          a content reference per PLAT-02 §3.2, never a database key
  examType                "IELTS"
  skill                   "WRITING"
  task                    1 | 2
  category                one value from §5.1 or §5.2
  topic, difficulty       filters, as Reading lessons carry them
  status                  "PUBLISHED" | "DRAFT"
  source                  provenance, per CNT-01 — who wrote it, that it is original

  prompt
    text                  the question, verbatim, in English
    instruction           the standard IELTS instruction line for that task
    minWords              150 | 250
    recommendedMinutes    20 | 40
    variant               ADVANTAGE_DISADVANTAGE only: "OUTWEIGH" | "BOTH"

  chart                   Task 1 only — series or rows the workspace renders

  guidance                the §6.3 specific layer
    requirements[]        task requirement checklist
    outline[]             paragraph plan, function per paragraph
    keyIdeas[]            deliberately incomplete
    keyFeatures[]         Task 1 only

the §6.2 generic layer is one shared object per task type, not repeated per prompt
```

A Writing submission is a `LearningAttempt` with `skill: "WRITING"` and a single `AttemptResponse` of `responseType: "ESSAY"` — both already exist in `apps/web/src/types/learning.types.ts`. `WRT-04` adds what a submission needs beyond that (mode, overrun, self-review notes); `WRT-07` persists it. No new attempt model.

---

## 8. What this does not decide

- **Exact UI, layout or shell chrome** — `WRT-03`, and `PLAT-03` for which shell variant Writing resolves to (Focused Practice for the workspace, Review for the review screen is the obvious mapping, not decided here).
- **The prompts themselves** — `WRT-02` writes them. This decides what a prompt must contain.
- **Wording of any learner-facing Vietnamese** — authored in `WRT-02`/`WRT-04`, subject to the deferred localisation policy.
- **Advisory heuristics** — `WRT-06` designs them; this only fixes their tone (§6.4).
- **Whether teachers ever review essays** — `WRT-09`, `TCH-04`.
- **Persistence, IDs, sync** — `WRT-07`, `BE-02`, `PLAT-02`.

---

## 9. Decisions taken

Six product calls the backlog left open. None was a technical question. Each is recorded with its reasoning and the cost of the alternative, so a later reader can see they were choices, not defaults.

| # | Decision | Decided | Why | Cost of the other choice |
|---|---|---|---|---|
| 1 | Academic only, or Academic + General Training? | **Academic only** | Reading is Academic-only; one target audience, one coherent product. GT Task 1 is a letter — a different skill with different criteria content | GT doubles the Task 1 content and the §6.2 generic layer |
| 2 | Task 1 in the MVP at all, or Task 2 only? | **Task 1 in, data-renderable types only** | The backlog already scoped 2–3 Task 1 prompts; charts-from-data makes them cheap and provenance-clean | Task 2 only is a smaller, faster MVP, but a learner cannot practise a full Writing test |
| 3 | Model essays or structure outlines? | **Outlines** (§6.3) | Cheaper, cleaner provenance, teaches shape without inviting copying | A model essay per prompt is more "complete" — and roughly triples authoring cost |
| 4 | Timed mode: hard stop at 0:00, or soft limit with recorded overrun? | **Soft, recorded** | Matches Reading's approach; the overrun *is* the feedback | A hard stop is more "real" but loses the essay mid-sentence |
| 5 | Self-check questions: answerable in-product (tick boxes saved with the submission) or read-only? | **Answerable** | It makes the framework an activity rather than a poster, and the ticks are a genuine, honest signal for a future `PROG-*`. *"Saved with the submission" is product intent, not a schema lock — `WRT-04` decides the local shape and `BE-02` the persisted one* | Read-only is trivially less work in `WRT-04` |
| 6 | Difficulty on prompts: band range like Reading, or none? | **Band range** | Consistency with Reading filters; learners already understand it | None is simpler; no filter |

These are settled. `WRT-02` (Writing Prompt Library) is unblocked and authors against §5 and §7; `WRT-03` follows against §4.

Reopening any of them needs a reason this document did not already weigh — not a preference.

---

## 10. Traceability

| Source | Contribution |
|---|---|
| `docs/backlog/master-backlog.md` — `WRT-02`…`WRT-09`, Section 9 | The scope line, the "never a fake numeric auto-score" rule, what is stretch and what is future |
| `docs/product/product-architecture-v1-decision-record.md` §3, §9 | Product Truth Principle; shell taxonomy |
| `AI-01`, `AI-03` | AI is gated and experimental; not a dependency |
| `CNT-01` | Prompt provenance must be clean; drives "charts are data" and "outlines not model essays" |
| `PLAT-02` §3.2 | Prompt ids are content references, never keys |
| `apps/web/src/types/learning.types.ts` | `skill: "WRITING"`, `responseType: "ESSAY"` already exist — no new attempt model |
| `apps/web/src/data/reading/lessons/*/index.ts` | The authored-data pattern prompts follow |
| IELTS public band descriptors (Task 1 / Task 2) | The four criteria and their meaning; used as a lens, never reproduced as a scale |
