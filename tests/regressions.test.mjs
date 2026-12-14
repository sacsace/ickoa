import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const require = createRequire(import.meta.url);
const { eventDateInput, parseEventDate } = require("@/lib/event-time");

test("Chennai date input returns the same instant across time zones and midnight", () => {
  const original = process.env.TZ;
  try {
    for (const zone of ["UTC", "Asia/Kolkata", "Asia/Seoul", "America/New_York"]) {
      process.env.TZ = zone;
      assert.equal(parseEventDate("2027-01-10T10:00").toISOString(), "2027-01-10T04:30:00.000Z");
      const midnight = parseEventDate("2027-01-01T00:00");
      assert.equal(midnight.toISOString(), "2026-12-31T18:30:00.000Z");
      assert.equal(eventDateInput(midnight), "2027-01-01T00:00");
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test("Reject impossible dates and inputs containing a second time zone", () => {
  for (const value of ["", "2027-02-29T10:00", "2027-01-01T24:00", "2027-01-01T10:00Z"]) {
    assert.throws(() => parseEventDate(value));
  }
});

test("DB scripts use the caller's configuration without leaking credentials", () => {
  const cwd = mkdtempSync(join(tmpdir(), "ickoa-config-"));
  const env = { ...process.env };
  delete env.DATABASE_URL;
  const config = join(cwd, ".env");
  try {
    const missing = spawnSync(process.execPath, [require.resolve("../scripts/check-db.mjs")], {
      cwd, env, encoding: "utf8",
    });
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /DATABASE_URL is required/);
    writeFileSync(config, 'DATABASE_URL="invalid://role:secret@localhost/example"');
    const fromFile = spawnSync(process.execPath, [require.resolve("../scripts/check-db.mjs")], {
      cwd, env, encoding: "utf8",
    });
    assert.equal(fromFile.status, 1);
    assert.match(fromFile.stderr, /Database query failed/);
    assert.doesNotMatch(fromFile.stdout + fromFile.stderr, /secret|invalid:\/\//);
  } finally {
    rmSync(config, { force: true });
    rmdirSync(cwd);
  }
});

test("DB scripts support environment-only configuration", () => {
  for (const file of ["check-db.mjs", "list-users.mjs"]) {
    const result = spawnSync(process.execPath, [require.resolve("../scripts/" + file)], {
      cwd: tmpdir(),
      env: { ...process.env, DATABASE_URL: "invalid://role:secret@localhost/example" },
      encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Database query failed/);
    assert.doesNotMatch(result.stdout + result.stderr, /secret|invalid:\/\/|ENOENT/);
  }
});

const testUrl = process.env.TEST_DATABASE_URL;
test("PostgreSQL regressions", { skip: !testUrl && "Set TEST_DATABASE_URL for a migrated test DB" }, async (t) => {
  const url = new URL(testUrl);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/ickoa_test");
  process.env.DATABASE_URL = testUrl;
  const { prisma } = require("@/lib/prisma");
  // Simulate the Next.js request context while exercising the real actions and queries.
  const user = await prisma.user.create({ data: { role: "SUPER_ADMIN", name: "Regression test" } });
  t.after(async () => {
    try {
      await prisma.user.delete({ where: { id: user.id } });
    } finally {
      await prisma.$disconnect();
    }
  });
  require.cache[require.resolve("@/lib/auth")] = { exports: { auth: async () => ({ user, site: user }) } };
  const cache = require("next/cache");
  t.mock.method(cache, "revalidatePath", () => {});
  const invalidate = t.mock.method(cache, "updateTag", () => {});
  const admin = require("@/actions/admin");
  const { createSiteEvent } = require("@/actions/events");
  const { POST } = require("@/app/api/events/checkin/route");
  const gallery = require("@/lib/gallery-data");
  const magazine = require("@/lib/magazine-data");

  await t.test("Member and admin dates agree, editing preserves covers, and only one scan succeeds", async (t) => {
    const input = {
      title: "Example", description: "Details", date: "2027-01-10T10:00",
      location: "Chennai", maxAttendees: 10,
    };
    const memberEvent = await createSiteEvent({ ...input, image: "/custom.jpg" });
    t.after(() => prisma.event.delete({ where: { id: memberEvent.id } }));
    const adminEvent = await admin.createEvent(input);
    t.after(() => prisma.event.delete({ where: { id: adminEvent.id } }));
    const saved = await prisma.event.findUniqueOrThrow({ where: { id: memberEvent.id } });
    assert.equal(saved.date.toISOString(), "2027-01-10T04:30:00.000Z");
    assert.deepEqual(saved.date, adminEvent.date);
    const changed = await admin.updateEvent(saved.id, { ...input, title: "Updated" });
    assert.equal(changed.image, "/custom.jpg");

    const qrCode = randomUUID();
    await prisma.eventRegistration.create({ data: { userId: user.id, eventId: saved.id, qrCode } });
    const scan = (value) => POST(new Request("http://localhost/api/events/checkin", {
      method: "POST", body: JSON.stringify({ qrCode: value }),
    }));
    const responses = await Promise.all(Array.from({ length: 8 }, () => scan(qrCode)));
    assert.equal(responses.filter((r) => r.status === 200).length, 1);
    assert.equal(responses.filter((r) => r.status === 400).length, 7);
    assert.equal((await scan(randomUUID())).status, 404);
    assert.equal((await scan(" ")).status, 400);
  });

  await t.test("Gallery hides unpublished albums, preserves custom covers and replaces deleted photos", async (t) => {
    assert.equal(await prisma.galleryAlbum.count(), 0);
    const sample = (await gallery.getGalleryAlbums())[0];
    const category = await prisma.galleryCategory.create({ data: { name: "Test", slug: randomUUID() } });
    const album = await prisma.galleryAlbum.create({
      data: { slug: sample.id, title: "Test", titleEn: "Test", category: category.slug, cover: "/custom.jpg" },
    });
    t.after(async () => {
      await prisma.galleryAlbum.delete({ where: { id: album.id } });
      await prisma.galleryCategory.delete({ where: { id: category.id } });
    });
    for (const src of ["/first.jpg", "/next.jpg"]) {
      const form = new FormData();
      form.set("albumId", album.id);
      form.set("photoUrl", src);
      await admin.addGalleryPhoto(form);
    }
    const visible = await gallery.getGalleryAlbumBySlug(album.slug);
    assert.equal(visible.cover, "/custom.jpg");
    await prisma.galleryAlbum.update({ where: { id: album.id }, data: { cover: visible.photos[0].src } });
    await admin.deleteGalleryPhoto(visible.photos[0].id);
    assert.equal((await gallery.getGalleryAlbumBySlug(album.id)).cover, "/next.jpg");
    await admin.deleteGalleryPhoto(visible.photos[1].id);
    assert.equal((await gallery.getGalleryAlbumPreviews())[0].cover, "/image/hero-community.jpg");
    invalidate.mock.resetCalls();
    await admin.toggleGalleryAlbumPublished(album.id, false);
    assert.equal(invalidate.mock.callCount(), 1);
    assert.equal(await gallery.getGalleryAlbumBySlug(album.id), null);
    assert.equal(await gallery.getGalleryAlbumBySlug(album.slug), null);
    assert.deepEqual(await gallery.getGalleryAlbums(), []);
    assert.deepEqual(await gallery.getGalleryAlbumPreviews(), []);
    await admin.toggleGalleryAlbumPublished(album.id, true);
    assert.equal((await gallery.getGalleryAlbumBySlug(album.slug)).title, "Test");
  });

  await t.test("Bundled magazine exists on a fresh DB, but cannot replace a hidden issue", async (t) => {
    assert.equal(await prisma.magazineIssue.count(), 0);
    assert.equal((await magazine.getLatestMagazineIssue()).id, "vol-16");
    const issue = await prisma.magazineIssue.create({
      data: { slug: "vol-16", volume: 16, publishedAt: "2023-12", coverImage: "/cover.jpg", pdfUrl: "/test.pdf" },
    });
    t.after(() => prisma.magazineIssue.delete({ where: { id: issue.id } }));
    assert.equal((await magazine.getLatestMagazineIssue()).pdfUrl, "/test.pdf");
    invalidate.mock.resetCalls();
    await admin.toggleMagazinePublished(issue.id, false);
    assert.equal(invalidate.mock.callCount(), 1);
    assert.deepEqual(await magazine.getPublishedMagazineIssues(), []);
    assert.equal(await magazine.getMagazineIssue("vol-16"), null);
    assert.equal(await magazine.getLatestMagazineIssue(), null);
    await admin.toggleMagazinePublished(issue.id, true);
    assert.equal((await magazine.getPublishedMagazineIssues())[0].pdfUrl, "/test.pdf");
  });
});
