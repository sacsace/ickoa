BEGIN;

ALTER TABLE "GalleryAlbum" ADD COLUMN "albumDate" DATE;
-- Prisma stores createdAt as a UTC timestamp without a time zone.
UPDATE "GalleryAlbum"
SET "albumDate" = ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date;
ALTER TABLE "GalleryAlbum"
  ALTER COLUMN "albumDate" SET NOT NULL,
  ALTER COLUMN "albumDate" SET DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date;

CREATE INDEX "GalleryAlbum_albumDate_createdAt_id_idx" ON "GalleryAlbum" ("albumDate", "createdAt", "id");

COMMIT;
