# TUT-05: days off for tutors

## Why

A tutor could only edit the weekly schedule, so a holiday or a sick day meant removing and re-adding hours, or being
booked anyway. TUT-05 lets a tutor block whole calendar days.

## Model

`TutorDayOff { id, tutorProfileId, date, reason?, createdAt }`, unique on `(tutorProfileId, date)`, cascade-deleted
with the profile. Migration `20261209140000_tut_05_days_off` creates one new table; nothing existing changes, no backfill.

`date` is a Postgres `DATE`, not a timestamp or a string: it is the day on the tutor's wall calendar
(`Asia/Ho_Chi_Minh`), has no time and no zone to get wrong, sorts and compares natively, and the unique constraint
is exactly "one row per day". The API exchanges it as `YYYY-MM-DD`. The reason (max 120 characters) is returned only to
the tutor; no public endpoint exposes it.

## API (approved tutors only; others get 404 `NO_TUTOR_PROFILE` or 403 `TUTOR_NOT_APPROVED`)

- `GET /tutors/me/days-off`: `{ timeZone, days: [{ date, reason }] }`, today (tutor's calendar) onward.
- `POST /tutors/me/days-off` `{ dates: string[1..31], reason? }` (strict zod; real dates only; no duplicates in one
  request) -> 201 with the new list. All or nothing.
- `DELETE /tutors/me/days-off/:date` -> 200 with the list; 404 `DAY_OFF_NOT_FOUND` (also for another tutor's day,
  since the lookup is by the caller's own profile).

Window: today up to 90 days ahead. Not just the 14-day booking window (`BOOKING_WINDOW_DAYS`, configurable to 60),
because a holiday is planned earlier than learners can book, and the block must already hold when the window
reaches it. 90 keeps the list small. Past dates are refused.

Errors: 422 `PAST_DATE`, 422 `DATE_TOO_FAR`, 400 `VALIDATION_FAILED` (bad shape, duplicates, long reason),
409 `DAY_ALREADY_OFF`, and 409 `DAY_HAS_BOOKINGS` with `details: { date, count }` when the day holds a
PENDING_PAYMENT or CONFIRMED booking. Nothing is cancelled for the tutor: they must deal with the lessons first
(cancel flow is unchanged). Cancelled, expired and completed bookings do not count; expired holds are swept first.

## Slots and booking

- `upcomingSlots` takes `daysOff` (set of `YYYY-MM-DD`) and skips every slot whose start falls on such a local day.
  The day is read in the tutor's time zone (`Asia/Ho_Chi_Minh` today; the profile field is not user-editable), so a
  23:30 slot belongs to that day and a 00:30 slot to the next, whatever the UTC date.
- `POST /tutors/:id/bookings` on a day off is refused with 409 `TUTOR_DAY_OFF` before the slot lookup.

The race between blocking a day and booking it is closed: adding days off runs the conflict check and the insert in one
transaction that first takes `FOR UPDATE` on the tutor's `TutorProfile` row; creating a booking takes `FOR SHARE` on
the same row inside its transaction and re-checks the day off before inserting. So either the booking commits first
(and the block is refused with `DAY_HAS_BOOKINGS`) or it waits and is refused with `TUTOR_DAY_OFF`. The early check
before the slot lookup stays, for a clean error in the common case.

`DAY_HAS_BOOKINGS` details: `{ date, count, dates: [{ date, count }, ...] }` (first conflict, and every conflicting day).
The conflict query is one range query bucketed by local day.

## Web

`/tutors/dashboard` has a "Ngày nghỉ" section under the weekly schedule: from/to date (a range expands to days, max
31), optional reason, a list of upcoming days off with a remove button, Vietnamese messages for each error code,
including "Ngày ... đã có N buổi học, hãy xử lý trước". The learner's slot list simply stops showing those days.

## Follow-ups

- Mobile: not changed in this branch (another branch edits the booking screens). The app has no tutor schedule screen
  today; if one is added, it should call the same three endpoints.
- A "cancel these lessons and block the day" shortcut; a notice to learners with a held slot.

## Tests

`apps/api/test/bookings.e2e-spec.ts`: unit tests for the rules at the Vietnam day boundary (23:30 vs 00:30) and
date validation; e2e for add/list/remove, validation, learners and other tutors, unapproved profile, slots skipping a day
off, a booking on a day off refused, and the 409 with a held or confirmed lesson (which stays untouched).
