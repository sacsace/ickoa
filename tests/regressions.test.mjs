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
const { applyNoticeDate, noticeDateInput } = require("@/lib/notice-date");

test("Notice dates follow Chennai midnight and preserve the original time of day", () => {
  const midnight = new Date("2026-12-31T18:30:00.123Z");
  assert.equal(noticeDateInput(midnight), "2027-01-01");
  assert.equal(noticeDateInput("2026-12-31T18:29:59.999Z"), "2026-12-31");
  assert.deepEqual(applyNoticeDate("2027-01-01", midnight), midnight);
  const leapDay = applyNoticeDate("2024-02-29", midnight);
  assert.equal(leapDay.toISOString(), "2024-02-28T18:30:00.123Z");
  assert.equal(noticeDateInput(leapDay), "2024-02-29");
  for (const value of ["", null, "0000-01-01", "2026-02-29", "2027-13-01", "2027-01-01T00:00Z"]) {
    assert.throws(() => applyNoticeDate(value), /등록일/);
  }
});

test("App install guidance targets phone browsers, not desktop or tablet browsers", () => {
  const { getPhonePlatform } = require("@/components/mobile/app-install");
  assert.equal(getPhonePlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Mobile/15E148"), "ios");
  assert.equal(getPhonePlatform("Mozilla/5.0 (Linux; Android 15) Chrome/130 Mobile Safari/537.36"), "android");
  for (const agent of [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36",
    "Mozilla/5.0 (iPad; CPU OS 18_0) Mobile/15E148",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Mobile/15E148",
    "Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0) Mobile/15E148",
    "Mozilla/5.0 (Linux; Android 14) Chrome/130 Safari/537.36",
    "Mozilla/5.0 (Linux; Android 14; Tablet) Mobile Safari/537.36",
  ]) assert.equal(getPhonePlatform(agent), undefined);
});

test("The public menu groups news and announcements under one entry", () => {
  const { mainNavigation } = require("@/data/navigation");
  const menus = mainNavigation.filter((item) => item.href.startsWith("/news"));
  assert.equal(menus.length, 1);
  assert.equal(menus[0].labelKo, "뉴스·공지사항");
  assert.deepEqual(menus[0].children.map((item) => [item.labelKo, item.href]), [
    ["뉴스", "/news"], ["공지 사항", "/news?type=notice"],
  ]);
});

test("The combined events menu retains every gallery destination once", () => {
  const { mainNavigation } = require("@/data/navigation");
  const menus = mainNavigation.filter((item) => ["/events", "/gallery"].includes(item.href));
  assert.equal(menus.length, 1);
  assert.equal(menus[0].labelKo, "행사·갤러리");
  assert.deepEqual(menus[0].children.map((item) => item.href), [
    "/events", "/gallery", "/gallery?category=life", "/gallery?category=ickoa", "/gallery?category=clubs",
  ]);
});

test("Editor styles preserve paragraph formatting, colors and responsive image placement", () => {
  const { sanitizeInlineStyle } = require("@/lib/sanitize-html");
  for (const style of [
    "text-align: center", "text-align: left", "text-align: right", "text-align: justify",
    "color: rgb(29, 78, 216)", "background-color: #fef08a", "font-size: x-large",
    "margin-left: 40px", "width: 45%; max-width: 100%; height: auto; margin-left: auto; margin-right: auto",
  ]) {
    assert.equal(sanitizeInlineStyle(style), style);
  }
  assert.equal(sanitizeInlineStyle("margin: 0px 0px 0px 40px"), "margin-left: 40px");
  assert.equal(sanitizeInlineStyle("position: fixed; text-align: off; color: url(abc); font-size: 900px"), "");
});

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
  const revalidatePath = t.mock.method(cache, "revalidatePath", () => {});
  const invalidate = t.mock.method(cache, "updateTag", () => {});
  const admin = require("@/actions/admin");
  const { createSiteEvent } = require("@/actions/events");
  const { POST } = require("@/app/api/events/checkin/route");
  const gallery = require("@/lib/gallery-data");
  const magazine = require("@/lib/magazine-data");

  await t.test("Homepage separates the latest public announcements from news before applying limits", async (t) => {
    const { getNews, getNoticeHeadlines } = require("@/lib/data");
    const { HOME_NOTICE_LIMIT } = require("@/lib/news-type");
    const { getAdminNews, getAdminNewsForEdit } = require("@/lib/admin-news");
    assert.equal(await prisma.news.count(), 0);
    assert.deepEqual(await getNoticeHeadlines(), []);
    const rows = [
      ["일반", "지역 소식"],
      ["공지", "회원 안내"],
      ["일반", "[공지] 일정 안내"],
      ["일반", "[공지사항] 회의 안내"],
      ["공지사항", "총회 안내"],
      ["공지사항", "일정 변경"],
      ["공지", "휴무 안내"],
      ["일반", "[공지] 모집 안내"],
      ["공지사항", "비공개", false],
    ].map(([category, title, published = true], i) => ({
      id: randomUUID(), category, title, published, content: "본문", region: "Chennai",
      createdAt: new Date(Date.UTC(2026, 11, i + 1)),
    }));
    await prisma.news.createMany({ data: rows });
    t.after(() => prisma.news.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } }));
    const titles = (items) => items.map((item) => item.title);
    assert.deepEqual(titles(await getNoticeHeadlines(HOME_NOTICE_LIMIT)), [
      "[공지] 모집 안내", "휴무 안내", "일정 변경", "총회 안내", "[공지사항] 회의 안내", "[공지] 일정 안내",
    ]);
    const notices = await getNoticeHeadlines();
    assert.equal(notices.length, 7);
    assert.deepEqual(notices.map(({ id }) => id), rows.slice(1, -1).reverse().map(({ id }) => id));
    assert.deepEqual(Object.keys(notices[0]).sort(), ["createdAt", "id", "region", "title"]);
    assert.deepEqual(titles(await getNews(1, "news")), ["지역 소식"]);
    assert.equal((await getNews()).length, 8);
    assert.deepEqual(titles(await getAdminNews("news")), ["지역 소식"]);
    assert.deepEqual(titles(await getAdminNews("notice")), titles(rows.slice(1).reverse()));
    assert.equal((await getAdminNewsForEdit(rows[2].id, "notice")).id, rows[2].id);
    await assert.rejects(getAdminNewsForEdit(rows[2].id, "news"),
      (error) => error.digest?.includes(`/admin/notices/${rows[2].id}`));
    invalidate.mock.resetCalls();
    await admin.updateNews(rows[4].id, { ...rows[4], category: "일반" });
    assert.equal(invalidate.mock.callCount(), 1);
    assert.deepEqual(titles(await getNoticeHeadlines(HOME_NOTICE_LIMIT)), [
      "[공지] 모집 안내", "휴무 안내", "일정 변경", "[공지사항] 회의 안내", "[공지] 일정 안내", "회원 안내",
    ]);
    assert.deepEqual(titles(await getAdminNews("news")), ["총회 안내", "지역 소식"]);
  });

  await t.test("Notice editor assigns its category and refreshes the public and admin lists", async (t) => {
    const { getNoticeHeadlines } = require("@/lib/data");
    const { getAdminNews } = require("@/lib/admin-news");
    const input = { type: "notice", title: "정기 총회", content: "본문", region: "Chennai" };
    revalidatePath.mock.resetCalls();
    invalidate.mock.resetCalls();
    const post = await admin.createNews(input);
    t.after(() => prisma.news.deleteMany({ where: { id: post.id } }));
    assert.equal(post.category, "공지사항");
    assert.equal((await getNoticeHeadlines())[0].id, post.id);
    assert.equal((await getAdminNews("notice"))[0].id, post.id);
    assert.deepEqual(await getAdminNews("news"), []);
    await admin.updateNews(post.id, { ...input, title: "총회 일정 변경" });
    assert.equal((await getNoticeHeadlines())[0].title, "총회 일정 변경");
    await admin.deleteNews(post.id);
    assert.deepEqual(await getNoticeHeadlines(), []);
    assert.deepEqual(await getAdminNews("notice"), []);
    assert.equal(invalidate.mock.callCount(), 3);
    const paths = revalidatePath.mock.calls.map((call) => call.arguments[0]);
    for (const path of ["/", "/news", "/admin", "/admin/notices", "/admin/news"]) {
      assert.equal(paths.filter((value) => value === path).length, 3);
    }
  });

  await t.test("Changing a notice date reorders admin, home and public lists before limiting results", async (t) => {
    const { getNoticeHeadlines } = require("@/lib/data");
    const { getAdminNews, getAdminNewsForEdit } = require("@/lib/admin-news");
    const { renderToStaticMarkup } = require("react-dom/server");
    const { default: NewsDetail } = require("@/app/(site)/news/[id]/page");
    const input = { type: "notice", content: "본문", region: "Chennai", title: "안내" };
    const ids = [];
    t.after(() => prisma.news.deleteMany({ where: { id: { in: ids } } }));
    for (const noticeDate of ["2026-12-20", "2026-12-01", "2026-12-10"]) {
      const post = await admin.createNews({ ...input, noticeDate });
      ids.push(post.id);
      assert.equal(noticeDateInput(post.createdAt), noticeDate);
    }
    const assertOrder = async (expected) => {
      assert.deepEqual((await getAdminNews("notice")).map((n) => n.id), expected);
      assert.deepEqual((await getNoticeHeadlines()).map((n) => n.id), expected);
      assert.deepEqual((await getNoticeHeadlines(2)).map((n) => n.id), expected.slice(0, 2));
    };
    await assertOrder([ids[0], ids[2], ids[1]]);
    const edited = await admin.updateNews(ids[1], { ...input, noticeDate: "2027-01-23" });
    await assertOrder([ids[1], ids[0], ids[2]]);
    assert.equal(noticeDateInput((await getAdminNewsForEdit(ids[1], "notice")).createdAt), "2027-01-23");
    const detail = await NewsDetail({ params: Promise.resolve({ id: ids[1] }) });
    assert.match(renderToStaticMarkup(detail), /dateTime="2027-01-23"/i);
    await assert.rejects(admin.updateNews(ids[1], { ...input, noticeDate: "2027-02-30" }), /등록일/);
    const textOnly = await admin.updateNews(ids[1], { ...input, title: "변경 안내" });
    assert.deepEqual(textOnly.createdAt, edited.createdAt);
    await assertOrder([ids[1], ids[0], ids[2]]);
  });

  await t.test("A resized notice image keeps its width and is not repeated as a cover", async (t) => {
    const { renderToStaticMarkup } = require("react-dom/server");
    const { default: NewsDetail } = require("@/app/(site)/news/[id]/page");
    const input = {
      type: "notice", title: "포스터 공지", region: "Chennai",
      content: '<p><img src="/poster.jpg" style="width: 100%; max-width: 100%; height: auto"></p>',
    };
    const { id, image } = await admin.createNews(input);
    t.after(() => prisma.news.deleteMany({ where: { id } }));
    assert.equal(image, "/poster.jpg");
    await admin.updateNews(id, { ...input, content: input.content.replace("width: 100%", "width: 43%") });
    const render = async () => renderToStaticMarkup(await NewsDetail({ params: Promise.resolve({ id }) }));
    const html = await render();
    assert.equal(html.match(/<img\b/g)?.length, 1);
    assert.match(html, /width: 43%; max-width: 100%; height: auto/);
    await admin.updateNews(id, { ...input, image: "/cover.jpg" });
    assert.equal((await render()).match(/<img\b/g)?.length, 2);
  });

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
    const magazineTitle = "다이나믹 코리안 첸나이 한인회보";
    assert.equal(await prisma.magazineIssue.count(), 0);
    assert.equal((await magazine.getLatestMagazineIssue()).id, "vol-16");
    assert.equal((await magazine.getLatestMagazineIssue()).title, magazineTitle);
    const issue = await prisma.magazineIssue.create({
      data: { slug: "vol-16", volume: 16, publishedAt: "2023-12", coverImage: "/cover.jpg", pdfUrl: "/test.pdf" },
    });
    t.after(() => prisma.magazineIssue.delete({ where: { id: issue.id } }));
    assert.equal((await magazine.getLatestMagazineIssue()).pdfUrl, "/test.pdf");
    assert.equal((await magazine.getLatestMagazineIssue()).title, magazineTitle);
    await prisma.magazineIssue.update({ where: { id: issue.id }, data: { title: "한인회보" } });
    assert.equal((await magazine.getPublishedMagazineIssues())[0].title, magazineTitle);
    await prisma.magazineIssue.update({ where: { id: issue.id }, data: { title: "창립 특집호" } });
    assert.equal((await magazine.getMagazineIssue("vol-16")).title, "창립 특집호");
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
