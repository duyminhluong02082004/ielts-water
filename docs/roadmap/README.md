# Roadmap mirror (DOC-03)

This directory is a lightweight internal reference, not the formal
submission. Two different documents live behind it, and they are not
interchangeable:

## The signed internship plan (v4) — authoritative

`ĐỀ CƯƠNG THỰC TẬP` — **signed 18/08/2026**, mentor Nguyễn Ngọc Đỉnh.
This is the actual approved artifact this task exists to reference. It
covers a 14-week internship window (`ielts_water_gantt_roadmap_v4_
internship_14week.xlsx`, W1–W14, 03/08–06/11/2026; Mobile explicitly out of
that 14-week scope — "Responsive web; native mobile/PWA nâng cao nằm ngoài
scope 14 tuần").

The file itself is **not duplicated in this repository** — it is kept with
the rest of the team's internship submission artifacts (Drive / local),
the same way the team already keeps every signed or historical planning
file out of git and only mirrors summaries into markdown. If a future
contributor needs the actual document, ask @duyminhluong02082004 or
@itsmire for the current location rather than assuming one exists here.

**Never edited, never rewritten.** Nothing in this directory changes it,
supersedes it, or should be read as replacing it.

## The working thesis roadmap (V5) — a team working draft, not approved

[`thesis-working-roadmap-v5.md`](./thesis-working-roadmap-v5.md) mirrors
`ielts_water_thesis_roadmap_v5_15week.xlsx` (created 25/09/2026 by
@duyminhluong02082004, on the team Drive). It is a **15-week working
planning assumption**, explicitly self-described in its own source
spreadsheet as *"pending confirmation against official graduation-thesis
documents"* — as of 25/09/2026 no authoritative graduation-thesis scope
document (đề cương khóa luận, phiếu đăng ký đề tài, faculty schedule) had
been located, so this working roadmap is the team's own planning tool
until one is found and reconciled against it (`V5-02` in the mirror).

Why this exists at all, given it isn't approved: the team needs a shared,
versioned place to plan the current 15-week push (staging, `VOC-04`, the
PWA extension, evaluation, report chapters) that both members can point
at, and the spreadsheet itself is the live editing surface — this
directory is the read-only, diffable mirror of it for the repo, updated
by re-running the export whenever the spreadsheet changes meaningfully,
not hand-edited.

**Read `thesis-working-roadmap-v5.md` as "what the team is currently
planning," never as "what the university approved."** If those two ever
need to be presented together (e.g. in the thesis report), say so
explicitly rather than letting the distinction blur.

## Re-mirroring V5

1. Open the live spreadsheet, `File → Download → Microsoft Excel (.xlsx)`.
2. Re-run the generator that produced `thesis-working-roadmap-v5.md` (ask
   whoever last regenerated it, or rebuild it from the sheet layout
   documented in that file's own section headings — each maps directly to
   one sheet: Calendar, Roadmap, History W1-W7, Critical Path, Mobile
   Scope, Evidence Tracker, Risks, Dashboard).
3. Commit the regenerated file whole — do not hand-patch it, or the next
   regeneration silently discards the hand patch.

## Traceability

- Backlog: `DOC-03`.
- Mirrored 26/09/2026 by @itsmire, from the spreadsheet @duyminhluong02082004
  shared the same day.
