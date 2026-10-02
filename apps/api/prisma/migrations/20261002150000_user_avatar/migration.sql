-- ACC-11: profile picture. Additive only: two nullable columns on User.
ALTER TABLE "User" ADD COLUMN "avatarKey" TEXT,
ADD COLUMN "avatarUpdatedAt" TIMESTAMPTZ(3);
