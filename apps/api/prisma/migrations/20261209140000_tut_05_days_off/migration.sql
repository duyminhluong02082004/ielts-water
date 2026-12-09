-- TUT-05: whole days a tutor does not teach.
CREATE TABLE "TutorDayOff" (
    "id" UUID NOT NULL,
    "tutorProfileId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TutorDayOff_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TutorDayOff_tutorProfileId_date_key" ON "TutorDayOff"("tutorProfileId", "date");

ALTER TABLE "TutorDayOff" ADD CONSTRAINT "TutorDayOff_tutorProfileId_fkey" FOREIGN KEY ("tutorProfileId") REFERENCES "TutorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
