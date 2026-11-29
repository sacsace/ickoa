BEGIN;

-- Preserve category values from older imports before enforcing the relations.
INSERT INTO "BusinessCategory" ("id", "name", "slug", "updatedAt")
SELECT 'legacy-business-' || md5(b."category"), b."category",
       'legacy-business-' || md5(b."category"), CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "category" FROM "Business") b
WHERE NOT EXISTS (SELECT 1 FROM "BusinessCategory" c WHERE c."name" = b."category");

INSERT INTO "GuideCategory" ("id", "name", "slug", "updatedAt")
SELECT 'legacy-guide-' || md5(g."category"), g."category",
       'legacy-guide-' || md5(g."category"), CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "category" FROM "Guide") g
WHERE NOT EXISTS (SELECT 1 FROM "GuideCategory" c WHERE c."name" = g."category");

INSERT INTO "GalleryCategory" ("id", "name", "slug", "updatedAt")
SELECT 'legacy-gallery-' || md5(a."category"),
       a."category" || ' (기존 분류 ' || md5(a."category") || ')',
       a."category", CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "category" FROM "GalleryAlbum") a
WHERE NOT EXISTS (SELECT 1 FROM "GalleryCategory" c WHERE c."slug" = a."category");

UPDATE "Business" b
SET "ownerId" = NULL
WHERE b."ownerId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u."id" = b."ownerId");

-- CreateIndex
CREATE INDEX "User_role_createdAt_id_idx" ON "User"("role", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Business_category_idx" ON "Business"("category");

-- CreateIndex
CREATE INDEX "Business_ownerId_idx" ON "Business"("ownerId");

-- CreateIndex
CREATE INDEX "Post_boardId_createdAt_id_idx" ON "Post"("boardId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Guide_category_idx" ON "Guide"("category");

-- CreateIndex
CREATE INDEX "GalleryAlbum_category_idx" ON "GalleryAlbum"("category");

-- AddForeignKey
ALTER TABLE "Business" ADD CONSTRAINT "Business_category_fkey" FOREIGN KEY ("category") REFERENCES "BusinessCategory"("name") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Business" ADD CONSTRAINT "Business_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Guide" ADD CONSTRAINT "Guide_category_fkey" FOREIGN KEY ("category") REFERENCES "GuideCategory"("name") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalleryAlbum" ADD CONSTRAINT "GalleryAlbum_category_fkey" FOREIGN KEY ("category") REFERENCES "GalleryCategory"("slug") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
