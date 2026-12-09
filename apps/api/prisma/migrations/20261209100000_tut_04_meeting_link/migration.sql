-- TUT-04: a meeting link for confirmed lessons. Additive: nullable columns, no backfill.
ALTER TABLE "TutorProfile" ADD COLUMN "defaultMeetingUrl" TEXT;
ALTER TABLE "Booking" ADD COLUMN "meetingUrl" TEXT;
