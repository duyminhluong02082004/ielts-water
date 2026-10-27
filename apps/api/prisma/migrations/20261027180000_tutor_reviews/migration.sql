-- TUT-03: reviews from completed lessons. Additive: one table, and a check
-- that a rating is 1 to 5.
-- CreateTable
CREATE TABLE "TutorReview" (
    "id" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "tutorProfileId" UUID NOT NULL,
    "learnerId" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TutorReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TutorReview_bookingId_key" ON "TutorReview"("bookingId");

-- CreateIndex
CREATE INDEX "TutorReview_tutorProfileId_createdAt_idx" ON "TutorReview"("tutorProfileId", "createdAt");

-- AddForeignKey
ALTER TABLE "TutorReview" ADD CONSTRAINT "TutorReview_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TutorReview" ADD CONSTRAINT "TutorReview_tutorProfileId_fkey" FOREIGN KEY ("tutorProfileId") REFERENCES "TutorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "TutorReview" ADD CONSTRAINT "TutorReview_rating_check" CHECK ("rating" BETWEEN 1 AND 5);
