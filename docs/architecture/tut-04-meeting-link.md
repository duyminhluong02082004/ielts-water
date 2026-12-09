# TUT-04: a meeting link for confirmed tutor lessons

## Why

After a booking was paid and confirmed, the tutor and the learner had no way to meet: no meeting URL, no contact
details (each side sees only a display name and an avatar), no chat. The TUT-03 contact guard keeps links out of the
tutor bio and headline, the booking note and reviews, on purpose: lessons and payments stay on the platform. A lesson
still needs a room, so TUT-04 adds one narrow, controlled place for it.

## What it does

- `TutorProfile.defaultMeetingUrl`: the tutor's usual room. Set or cleared with `PATCH /tutors/me`.
- `Booking.meetingUrl`: a link for one lesson only. Set or cleared with `PUT /bookings/:id/meeting-link` (`{ url: string | null }`).
- Effective link = `booking.meetingUrl ?? tutor.defaultMeetingUrl`.
- `PUT /bookings/:id/meeting-link`: only the tutor of that booking (anyone else gets 404, like cancelling), only while the
  booking is CONFIRMED (409 `NOT_CONFIRMED`) and the lesson has not ended (409 `LESSON_ENDED`). Setting a link
  notifies the learner (`booking.meeting_link`, "Gia sư đã cập nhật link buổi học"). The `booking.confirmed`
  notification to the learner mentions the link when the tutor already has a default room.
- Notifications: the learner is told only when the link they would open changes. Setting the same link again says
  nothing; clearing a lesson's own link (falling back to the default room) counts as a change. When the tutor changes
  or clears the default room, learners of upcoming confirmed lessons without a link of their own are told (the next
  100 lessons, best-effort). Notices are grouped per lesson (`groupKey`), so repeated changes while the first is unread
  collapse into one. The "lesson not ended" check is part of the update itself, so it cannot race.
- A tutor whose profile is under review (SUBMITTED) may still change the default room, and nothing else.
- Web: the tutor dashboard has the default-room field and an "Đổi link buổi này" inline edit on each upcoming
  lesson; `/bookings` has a "Vào buổi học" button (new tab, `rel="noopener noreferrer"`). The mobile bookings screen shows
  the same button (`Linking.openURL`). The tutor has no mobile dashboard, so nothing changes there.

## Strict shapes instead of the contact guard

These fields are not run through the contact guard: detecting "contact details" inside a URL cannot be done reliably
(phone numbers hide in ids, encodings and subdomains). Instead the link is held to strict shapes: every
part is fixed, numeric, or a token-like value that must pass a strict check, and anything else is refused
(`bookings/meeting-link.rules.ts`):

- Raw string: at most 800 characters (real Teams links run to several hundred); printable ASCII only; `https://` only,
  with the host written in lowercase; no userinfo, no non-default port, no fragment, no backslash, no trailing `?`, and
  no `%` that is not followed by two hex digits.
- Exact hosts only, no vanity subdomains: `meet.google.com`; `teams.microsoft.com`, `teams.live.com`; `zoom.us` and
  `usNNweb.zoom.us` (e.g. `us02web.zoom.us`). A Zoom vanity host (`company.zoom.us`), `scheduler.zoom.us` and
  `events.zoom.us` are refused.
- The whole path must match:
  - Meet: `/abc-defg-hij` (capitals are lowercased, a trailing slash dropped, stored canonical). A code that spells an
    app or mail name is refused.
  - Zoom: `/j|s|w/<id>` and `/wc/join/<id>`, id = 9-11 digits, no leading 0. The personal room `/my/<name>` is **not**
    accepted (the name is free text): the tutor is told to use the `zoom.us/j/<meeting id>` link.
  - Teams: `/l/meetup-join/19:meeting_<token>@thread.v2|tacv2/<0 or epoch ms>` on `teams.microsoft.com` only, where the
    token is 48 URL-safe base64 characters that must decode to a GUID (this is what Teams issues), or the channel form
    `19:<32 hex>@thread.tacv2|skype`; `:` and `@` as written or as `%3a` / `%40`, never double-encoded. And
    `/meet/<6-20 digits>` (no leading 0) on both Teams hosts.
- Query keys are allowlisted per service, each value has a tight shape, and unknown or repeated keys are refused:
  - Zoom: `pwd` (random token `[A-Za-z0-9]{16,64}` with optional `.1`), `omn` (a meeting id), `from=addon`.
  - Meet: `authuser`, `hs`, `pli`, `ijlm` (digits; `ijlm` is a 13-digit millisecond time).
  - Teams: `context` (JSON with only `Tid` (required) and `Oid` as GUIDs, `IsBroadcastMeeting` as a boolean and `role`
    as one of `a`, `p`, `attendee`, `presenter`), `p` (random token, 8-40 characters), `anon` (`true` or `false`),
    `deeplinkId` (a GUID), `btype` (one letter).
  - A random token (`pwd`, `p`) is refused if it holds a run of 6 or more digits or an app or mail word (zalo, gmail,
    yahoo, tele, viber, whatsapp, facebook, skype, discord, tiktok, wechat, signal…). Values are percent-decoded up to
    3 times; any escape left after that is refused.
- Stored as the canonical `URL.href`.
- A failure is a 422 `INVALID_MEETING_URL` with a Vietnamese message.

A chat link, a social page, a shortener or text smuggled into a host, path or most query keys cannot pass, so the field
is far harder to use for moving a deal off the platform than free text. `contact-guard.ts` is unchanged: a link in the
bio, the headline, a note or a review is still refused.

## Known residual risk

The shape checks cannot fully stop contact details from being smuggled in through:

- the Zoom `pwd` query value and the Teams `p` parameter (token-like values: the digit-run and app-word checks catch the
  obvious cases, not an encoded or spelled-out one);
- Meet meeting codes (three plus four plus three letters can spell a handle);
- a numeric meeting id (Zoom, Teams `/meet/`), which can coincide with digits a tutor chose.

What limits it: the per-service strict shapes above (everything else in the link is fixed or validated), the 800-character
maximum length, the link being shown only to the two sides of a CONFIRMED lesson, and reports and moderation still applying
to a tutor who abuses it. A possible future option is to drop `pwd` and `p` (a learner can still enter the room from the
meeting id) or to flag those values for moderation.

## Exposure rule

The effective link is returned only by `GET /bookings/mine` (the learner of that booking) and `GET /tutors/me/bookings`
(the tutor), and only while the booking is CONFIRMED (`effectiveMeetingUrl`). It never appears in the public tutor
profile, the directory, slots or reviews, never to another learner, and never while the booking is PENDING_PAYMENT,
cancelled, expired or completed. Admin views are unchanged (they do not show it; follow-up: admins cannot yet see a booking's meeting link, which
will matter for dispute handling). The notifications carry no link, only
a pointer to "Buổi học của tôi".

## Migration impact

`20261209100000_tut_04_meeting_link`: two additive nullable `TEXT` columns (`TutorProfile.defaultMeetingUrl`,
`Booking.meetingUrl`). No backfill, no data migration, no index; existing rows read as "no link". Rolling back the
code leaves the columns unused.

## Tests

`apps/api/test/bookings.e2e-spec.ts`: allowlist accept/reject (unit); default visible to the learner on a confirmed
lesson; per-lesson override wins and notifies; other learners, the public profile, slots, directory and reviews never
contain it; a pending or cancelled booking does not expose it; a non-tutor cannot set it; a non-allowlisted host is
refused; no changes after the lesson ended.
