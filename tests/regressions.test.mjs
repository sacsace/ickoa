import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const require = createRequire(import.meta.url);
const { eventDateInput, parseEventDate } = require("@/lib/event-time");
const { applyNoticeDate, noticeDateInput } = require("@/lib/notice-date");

test("Album title translation preserves years, avoids translating English and rejects incomplete results", async () => {
  const { translateAlbumTitle } = require("@/lib/album-translation");
  const { isSafeGallerySlug, slugifyGallery } = require("@/lib/gallery-slug");
  const translated = await translateAlbumTitle("2016년 한글학교 졸업과 입학", async (text) => {
    assert.equal(text, "졸업식 및 입학식");
    return "Graduation and Entrance Ceremony";
  });
  assert.equal(translated, "2016 Korean Language School Graduation and Entrance Ceremonies");
  assert.equal(await translateAlbumTitle("2026년 3월 사진전", async (text) => {
    assert.equal(text, "사진전");
    return "Photo Exhibition";
  }), "March 2026 Photo Exhibition");
  assert.equal(await translateAlbumTitle("2025년 12월 7일 첸나이한인회 송년회", async (text) => {
    assert.equal(text, "송년회");
    return "Year-End Party";
  }), "December 7, 2025 Korean Association in Chennai Year-End Party");
  assert.equal(await translateAlbumTitle("  Chennai 2026  ", assert.fail), "Chennai 2026");
  await assert.rejects(translateAlbumTitle("사진전", async () => "사진전"));
  assert.ok(isSafeGallerySlug(slugifyGallery("a".repeat(59) + " community event")));
});

test("News metadata prefers sharing tags and escapes the excerpt for the editor", () => {
  const { articleMetadata } = require("@/lib/news-import");
  const article = articleMetadata(
    '<title>신문</title><meta content="첸나이 &amp; 한인회" property="og:title">' +
    '<meta name="description" content="홈페이지"><meta property="og:description" content="&lt;img src=x&gt; &amp; 소식">' +
    '<meta property="og:image" content="../cover.jpg"><script>document.write("bad")</script>'
  );
  assert.equal(article.title, "첸나이 & 한인회");
  assert.equal(article.content, "<p>&lt;img src=x&gt; &amp; 소식</p>");
  assert.equal(article.image, "../cover.jpg");
  const fallback = articleMetadata('<article><h1>신년회</h1><p>첫 <b>문단</b></p><p>두 번째 문단</p></article>');
  assert.equal(fallback.title, "신년회");
  assert.equal(fallback.content, "<p>첫 문단</p>");
});

test("News import validates redirect destinations, DNS addresses, media types and size limits", async (t) => {
  const { Readable } = require("node:stream");
  const { newsSourceUrl } = require("@/lib/news-source");
  const { fetchNewsResource } = require("@/lib/news-fetch");
  const url = "https://paper.example/story?id=5";
  for (const source of ["javascript:alert(1)", "file:///test", "http://127.0.0.1", "http://[::1]",
    "http://localhost", "https://user:pass@paper.example/", "https://paper.example:9000/"]) {
    assert.equal(newsSourceUrl(source), null);
  }
  const reply = { statusCode: 302, headers: { location: "http://127.0.0.1/" } };
  const get = t.mock.method(require("node:https"), "get", (href, options, respond) => {
    respond(Object.assign(Readable.from([Buffer.from("body")]), reply));
    return new (require("node:events").EventEmitter)();
  });
  await assert.rejects(fetchNewsResource(url, "article"), /Invalid news URL/);
  assert.equal(get.mock.callCount(), 1);
  const { lookup } = get.mock.calls[0].arguments[1];
  t.mock.method(require("node:dns"), "lookup", (name, options, callback) => {
    callback(null, [{ address: "10.0.0.1", family: 4 }]);
  });
  lookup("paper.example", { all: true }, (error) => assert.match(error.message, /Non-public/));
  reply.statusCode = 200;
  reply.headers = { "content-type": "application/json" };
  await assert.rejects(fetchNewsResource(url, "article"), /Invalid news response/);
  reply.headers = { "content-type": "image/jpeg", "content-length": "6000000" };
  await assert.rejects(fetchNewsResource(url, "image"), /Invalid news response/);
});

test("Event signups use Chennai time, an inclusive start and an exclusive deadline", () => {
  const { parseSchedule, registrationStatus } = require("@/lib/event-status");
  const input = {
    date: "2027-01-23T10:00", maxAttendees: 2,
    registrationOpensAt: "2027-01-01T08:30", registrationClosesAt: "2027-01-21T20:30",
  };
  const event = parseSchedule(input);
  assert.equal(event.registrationOpensAt.toISOString(), "2027-01-01T03:00:00.000Z");
  const start = event.registrationOpensAt.getTime();
  const end = event.registrationClosesAt.getTime();
  assert.equal(registrationStatus(event, 0, start - 1), "upcoming");
  assert.equal(registrationStatus(event, 0, start), "open");
  assert.equal(registrationStatus(event, 2, start), "full");
  assert.equal(registrationStatus(event, 1, end - 1), "open");
  assert.equal(registrationStatus(event, 1, end), "closed");
  assert.equal(registrationStatus(event, 1, event.date.getTime()), "ended");
  const immediate = parseSchedule({ ...input, registrationOpensAt: "", registrationClosesAt: "" });
  assert.equal(registrationStatus(immediate, 1, start - 1000), "open");
  assert.equal(registrationStatus(immediate, 1, immediate.date.getTime()), "ended");
  for (const invalid of [
    { registrationClosesAt: input.registrationOpensAt }, { registrationClosesAt: "2027-01-23T10:01" },
    { registrationOpensAt: "2027-02-30T08:30" }, { registrationMode: "INVALID" },
    { maxAttendees: 0 }, { maxAttendees: 1.5 }, { maxAttendees: 2147483648 },
  ]) assert.throws(() => parseSchedule({ ...input, ...invalid }));
});

test("Event downloads use local dates and safe names without including the QR token", () => {
  const { eventFileName } = require("@/lib/event-download");
  const date = new Date("2027-01-22T21:00:00Z");
  assert.equal(eventFileName("골프/대회: 신년회", date, "QR.png"), "2027-01-23_골프 대회 신년회_QR.png");
  assert.equal(eventFileName("..", date, "참가신청자.xlsx"), "2027-01-23_행사_참가신청자.xlsx");
});

test("Root can manage content from either portal without elevating a different signed-in member", () => {
  const { getContentActor, canManageSiteResource } = require("@/lib/site-permissions");
  const admin = { id: "admin", role: "SUPER_ADMIN", loginId: "root" };
  const member = { id: "member", role: "MEMBER", name: "root" };
  assert.equal(canManageSiteResource(getContentActor({ admin }), null), true);
  assert.equal(canManageSiteResource(getContentActor({ site: admin }), "someone"), true);
  assert.equal(canManageSiteResource(getContentActor({ admin, site: member }), "someone"), false);
  assert.equal(canManageSiteResource(getContentActor({ site: member }), "member"), true);
  assert.equal(canManageSiteResource(getContentActor({ site: member }), null), false);
  assert.equal(canManageSiteResource(getContentActor(null), "member"), false);
});

test("Photo and PDF swipes require a deliberate horizontal movement", () => {
  const { swipeStep } = require("@/lib/use-page-swipe");
  assert.equal(swipeStep(-80, 14), 1);
  assert.equal(swipeStep(48, -10), -1);
  assert.equal(swipeStep(0, 0), 0);
  assert.equal(swipeStep(-47, 0), 0);
  assert.equal(swipeStep(60, 60), 0);
  assert.equal(swipeStep(-70, -180), 0);
});

test("Album paste reads images once, preserves text paste and validates the whole selection", () => {
  const { clipboardMedia, galleryImageError } = require("@/lib/gallery-images");
  const png = new File(["png"], "image.png", { type: "image/png" });
  const jpeg = new File(["jpg"], "clipboard", { type: "image/jpeg" });
  const items = [
    { kind: "string", type: "text/plain" },
    { kind: "file", getAsFile: () => png },
    { kind: "file", getAsFile: () => jpeg },
  ];
  assert.deepEqual(clipboardMedia({ files: [], items: [items[0]] }), []);
  assert.deepEqual(clipboardMedia({ files: [png], items }), [png]);
  const images = clipboardMedia({ files: [], items });
  assert.deepEqual(images.map((file) => file.name), ["image.png", "image.jpg"]);
  assert.deepEqual(clipboardMedia({ files: [png, jpeg], items }).map((file) => file.type), ["image/png", "image/jpeg"]);
  assert.equal(galleryImageError(images), null);
  assert.match(galleryImageError([new File(["svg"], "x.svg", { type: "image/svg+xml" })]), /JPEG/);
  assert.equal(galleryImageError([png, { type: "image/jpeg", size: 25 * 1024 * 1024 }]), null);
});

test("Album videos have an independent per-file limit and keep their order on paste", () => {
  const { galleryMediaError, galleryVideoType, clipboardMedia, isGalleryVideo } = require("@/lib/gallery-images");
  const { MAX_UPLOAD_BYTES } = require("@/lib/upload-size");
  const clip = new File(["sample"], "clip.MOV");
  const still = new File(["still"], "photo.png", { type: "image/png" });
  assert.equal(galleryVideoType(clip), "mov");
  assert.deepEqual(clipboardMedia({ files: [clip, still] }), [clip, still]);
  assert.equal(isGalleryVideo("/uploads/clip.MOV?version=2"), true);
  const movie = { type: "video/mp4", size: MAX_UPLOAD_BYTES };
  assert.equal(galleryMediaError([movie, movie, still]), null);
  assert.match(galleryMediaError([{ ...movie, size: MAX_UPLOAD_BYTES + 1 }]), /200MB/);
});

test("Album uploads leave photos within both the 5 MB and 25 MB limits untouched", async () => {
  const { prepareGalleryPhotos } = require("@/lib/compress-gallery-images");
  const { MAX_GALLERY_IMAGE_BYTES, needsPhotoCompression } = require("@/lib/gallery-images");
  const files = Array.from({ length: 5 }, () => ({ type: "image/jpeg", size: MAX_GALLERY_IMAGE_BYTES }));
  assert.equal(await prepareGalleryPhotos(files, assert.fail), files);
  assert.equal(needsPhotoCompression([...files, { size: 1 }]), true);
  assert.equal(needsPhotoCompression([{ size: MAX_GALLERY_IMAGE_BYTES + 1 }]), true);
  await assert.rejects(prepareGalleryPhotos([{ type: "image/png", size: 0 }], assert.fail), /내용이 없는/);
});

test("Gallery resizes every oversized still in order, including batches below 25 MB", async (t) => {
  const { prepareGalleryPhotos } = require("@/lib/compress-gallery-images");
  const { MAX_GALLERY_IMAGE_BYTES, MAX_GALLERY_BYTES, galleryBytes } = require("@/lib/gallery-images");
  const original = { document: globalThis.document, createImageBitmap: globalThis.createImageBitmap };
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  globalThis.createImageBitmap = async () => ({ width: 640, height: 480, close() {} });
  globalThis.document = { createElement: () => ({
    getContext: () => ({ drawImage() {} }),
    toBlob: (done, type) => done(new Blob(["smaller"], { type })),
  }) };
  const photo = (name, size) => ({ type: "image/jpeg", name, size });
  const small = photo("small.jpg", 26000);
  const files = [photo("cover.jpg", MAX_GALLERY_IMAGE_BYTES + 1), small, photo("other.jpg", 8000000)];
  const output = await prepareGalleryPhotos(files, () => {});
  assert.deepEqual(output.map((file) => file.name), files.map((file) => file.name));
  assert.equal(output[1], small);
  assert.ok(output.every((file) => file.size <= MAX_GALLERY_IMAGE_BYTES));
  const batch = Array.from({ length: 7 }, (_, i) => photo(i + ".jpg", 4000000));
  assert.ok(galleryBytes(await prepareGalleryPhotos(batch, () => {})) <= MAX_GALLERY_BYTES);
  // The same bit in a plain VP8 payload must not skip compression.
  const webp = (chunk) => ({
    ...photo("image.webp", MAX_GALLERY_IMAGE_BYTES + 1), type: "image/webp",
    slice: () => new Blob(["RIFF....WEBP", chunk, "....", Uint8Array.of(2)]),
  });
  const animated = webp("VP8X");
  const [still, animation] = await prepareGalleryPhotos([webp("VP8 "), animated], () => {});
  assert.ok(still.size <= MAX_GALLERY_IMAGE_BYTES);
  assert.equal(animation, animated);
});

test("Gallery compression keeps both animation frames and playback timing", async () => {
  const sharp = require("sharp");
  const { compressStoredPhoto } = require("@/lib/gallery-photo");
  const gif = await sharp(Buffer.concat([Buffer.alloc(300, 42), Buffer.alloc(300, 128)]), {
    raw: { width: 10, height: 20, pageHeight: 10, channels: 3 },
  }).gif({ delay: [120, 130] }).toBuffer();
  const result = await sharp(await compressStoredPhoto(gif)).metadata();
  assert.equal(result.format, "webp");
  assert.equal(result.pages, 2);
  assert.deepEqual(result.delay, [120, 130]);
});

test("List search accepts repeated parameters and handles optional fields and numbers", () => {
  const { listQuery, matchesQuery } = require("@/lib/list-search");
  assert.equal(listQuery({ q: ["  Chennai  ", "ignored"] }), "Chennai");
  assert.equal(listQuery({}), "");
  assert.ok(matchesQuery("chENNai", null, "Chennai", undefined));
  assert.ok(matchesQuery("2026", 2026));
  assert.ok(matchesQuery("  ", null));
  assert.equal(matchesQuery("undefined", undefined), false);
});

test("Directory sorts by category and name descending before paging, and supports all headers", () => {
  const { sortBusinesses, defaultBusinessSort } = require("@/lib/business-sort");
  const rows = [
    { id: "1", category: "건설", name: "한빛", address: "3", region: "다", website: "c.test", phone: "300" },
    { id: "2", category: "제조", name: "나래", address: "2", region: "나", website: "b.test", contactPhone: "200" },
    { id: "3", category: "제조", name: "다온", address: "1", region: "가", website: "a.test", phone: "100" },
  ];
  const ids = (sort) => sortBusinesses(rows, sort).map((row) => row.business.id);
  assert.deepEqual(ids(defaultBusinessSort), ["3", "2", "1"]);
  assert.deepEqual(ids({ key: "category", direction: "ascending" }), ["1", "2", "3"]);
  assert.deepEqual(ids({ key: "name", direction: "ascending" }), ["2", "3", "1"]);
  for (const key of ["address", "region", "website", "phone"]) {
    assert.deepEqual(ids({ key, direction: "ascending" }), ["3", "2", "1"]);
    assert.deepEqual(ids({ key, direction: "descending" }), ["1", "2", "3"]);
  }
  const reversed = sortBusinesses(rows, { key: "number", direction: "descending" });
  assert.deepEqual(reversed.map((row) => row.number), [3, 2, 1]);
  assert.equal(reversed[0].business.id, "1");
  const many = Array.from({ length: 42 }, (_, i) => ({ ...rows[0], id: String(i), name: "기업" + i }));
  const page = sortBusinesses(many, defaultBusinessSort).slice(20, 40);
  assert.equal(page[0].number, 21);
  assert.equal(page[0].business.name, "기업21");
  assert.deepEqual(rows.map((row) => row.id), ["1", "2", "3"]);
});

test("Admin sorting keeps filtered row numbers stable across all four headers", () => {
  const { sortAdminBusinesses } = require("@/lib/business-sort");
  const items = Array.from({ length: 24 }, (_, index) => ({
    id: String(index), name: "기업 " + (index + 1),
    category: index % 2 ? "제조" : "유통", region: index % 2 ? "Chennai" : "Bengaluru",
  }));
  const sort = (key, direction = "ascending") => sortAdminBusinesses(items, { key, direction });
  assert.equal(sort("number")[0].number, 1);
  assert.equal(sort("number", "descending")[0].number, 24);
  assert.equal(sort("name")[20].item.name, "기업 21");
  assert.equal(sort("name", "descending")[0].item.name, "기업 24");
  assert.equal(sort("name", "descending")[0].number, 1);
  for (const key of ["category", "region"]) {
    assert.equal(sort(key)[0].item.id, "0");
    assert.equal(sort(key, "descending")[0].item.id, "1");
    assert.equal(sort(key, "descending")[0].number, 23);
  }
  assert.equal(items[0].id, "0");
});

test("Business map uses place coordinates before the map center and excludes unresolved links", () => {
  const { parseLatLngFromMapsUrl, resolveBusinessCoords } = require("@/lib/google-maps-url");
  const mapsUrl = "https://www.google.com/maps/place/Office/@12.8,80.1,13z/data=!3d12.9!4d80.2";
  assert.deepEqual(parseLatLngFromMapsUrl(mapsUrl), { lat: 12.9, lng: 80.2 });
  assert.deepEqual(resolveBusinessCoords({ mapsUrl, lat: 13, lng: 80 }), { lat: 13, lng: 80 });
  assert.equal(parseLatLngFromMapsUrl("https://maps.app.goo.gl/example"), null);
  assert.equal(parseLatLngFromMapsUrl("https://maps.google.com/?q=99,211"), null);
});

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

test("Magazine uploads accept PDF and Word documents and reject mislabeled or oversized files", async () => {
  const { magazineDocumentType, magazineDocumentError, magazineCoverError, MAX_MAGAZINE_BYTES } = require("@/lib/magazine-document");
  const { prepareMagazinePdf } = require("@/lib/magazine-pdf");
  for (const ext of ["DOC", "DocX", "pdf"]) {
    const file = new File(["invalid data"], "회보." + ext);
    assert.equal(magazineDocumentType(file), ext.toLowerCase());
    assert.match(magazineCoverError(file), /이미지/);
    await assert.rejects(prepareMagazinePdf(file), /유효한/);
  }
  const pdf = await prepareMagazinePdf(new File(["%PDF-1.7"], "창간호.PDF"));
  assert.equal(pdf.filename, "창간호.pdf");
  assert.equal(pdf.buffer.toString(), "%PDF-1.7");
  assert.match(magazineDocumentError(new File(["data"], "file.docm")), /DOCX/);
  assert.match(magazineDocumentError(new File([], "empty.pdf")), /빈 파일/);
  assert.match(magazineDocumentError({ name: "big.docx", size: MAX_MAGAZINE_BYTES + 1 }), /25MB/);
});

test("Magazine files added at runtime support full and partial reads from the upload volume", async () => {
  const { GET } = require("@/app/api/magazine/[file]/route");
  const root = mkdtempSync(join(tmpdir(), "ickoa-magazine-"));
  const previous = process.env.UPLOAD_ROOT;
  const file = "123-___.PDF";
  const read = (range, name = file) => GET(new Request("http://localhost/magazine/" + name, {
    headers: range ? { Range: range } : {},
  }), { params: Promise.resolve({ file: name }) });
  try {
    process.env.UPLOAD_ROOT = root;
    assert.equal((await read()).status, 404);
    mkdirSync(join(root, "magazine"));
    writeFileSync(join(root, "magazine", file), "%PDF-1.7");
    const full = await read();
    assert.equal(full.status, 200);
    assert.equal(full.headers.get("content-type"), "application/pdf");
    assert.equal(full.headers.get("accept-ranges"), "bytes");
    assert.equal(await full.text(), "%PDF-1.7");
    const first = await read("bytes=0-3");
    assert.equal(first.status, 206);
    assert.equal(first.headers.get("content-range"), "bytes 0-3/8");
    assert.equal(first.headers.get("content-length"), "4");
    assert.equal(await first.text(), "%PDF");
    assert.equal(await (await read("bytes=5-")).text(), "1.7");
    assert.equal(await (await read("bytes=-3")).text(), "1.7");
    assert.equal((await read("bytes=8-")).status, 416);
    assert.equal((await read(null, "../" + file)).status, 404);
    assert.equal((await read(null, "document.html")).status, 404);
    assert.equal(await (await read("bytes=0-3", "dynamic-korean-vol16.pdf")).text(), "%PDF");
  } finally {
    if (previous === undefined) delete process.env.UPLOAD_ROOT;
    else process.env.UPLOAD_ROOT = previous;
    rmSync(root, { recursive: true, force: true });
  }
});

test("Editor tables support optional headings and turn spreadsheet text into escaped cells", () => {
  const { blankTableHtml, tabularTextHtml } = require("@/components/community/editor-table");
  const { plainTextFromHtml } = require("@/lib/sanitize-html");
  const meeting = blankTableHtml(11, 5, true);
  assert.equal(meeting.match(/<tr>/g).length, 11);
  assert.equal(meeting.match(/<th scope="col">/g).length, 5);
  assert.equal(meeting.match(/<td>/g).length, 50);
  assert.equal(plainTextFromHtml(meeting), "");
  assert.equal(blankTableHtml(1, 2, false).match(/<td>/g).length, 2);
  assert.doesNotMatch(blankTableHtml(2, 2, false), /<th/);
  assert.equal(tabularTextHtml("안내문\n다음 문단"), "");
  const cells = tabularTextHtml("시간\t안건\r\n18:00\t<문서> & 안내\r\n");
  assert.match(cells, /<td>&lt;문서&gt; &amp; 안내<\/td>/);
  assert.equal(plainTextFromHtml(cells), "시간\t안건\n18:00\t<문서> & 안내");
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
  const sessions = new AsyncLocalStorage();
  require.cache[require.resolve("@/lib/auth")] = {
    exports: { auth: async () => sessions.getStore() ?? { user, site: user } },
  };
  const cache = require("next/cache");
  const revalidatePath = t.mock.method(cache, "revalidatePath", () => {});
  const invalidate = t.mock.method(cache, "updateTag", () => {});
  const admin = require("@/actions/admin");
  const { createSiteEvent } = require("@/actions/events");
  const { POST } = require("@/app/api/events/checkin/route");
  const gallery = require("@/lib/gallery-data");
  const magazine = require("@/lib/magazine-data");
  const { getMyContent } = require("@/lib/my-content");

  await t.test("Business pages preserve global Korean ordering, filters, numbering and hidden values", async (t) => {
    const { getBusinessPage } = require("@/lib/data");
    const category = "directory-" + randomUUID();
    await prisma.businessCategory.create({ data: { name: category, slug: category } });
    t.after(async () => {
      await prisma.business.deleteMany({ where: { category } });
      await prisma.businessCategory.delete({ where: { name: category } });
    });
    await prisma.business.createMany({
      data: Array.from({ length: 43 }, (_, i) => ({
        category, name: "기업 " + (i + 1), address: "주소 " + i, region: "지역 " + (43 - i),
        contactPhone: String(i + 1), phone: String(i + 1), website: "example.org/" + i,
        hideContactPhone: i === 0, hideWebsite: i === 0, hideAddress: i === 0,
        ownerId: i === 0 ? user.id : null,
      })),
    });
    const get = (params, viewer = null) => getBusinessPage({ category, ...params }, viewer);
    const first = await get({ sort: "name" });
    assert.deepEqual([first.totalCount, first.totalPages, first.rows.length], [43, 3, 20]);
    assert.equal(first.rows[1].business.name, "기업 2");
    assert.equal(first.rows[0].business.contactPhone, null);
    assert.equal(first.rows[0].business.website, null);
    assert.equal(first.rows[0].business.address, "");
    assert.equal((await get({ sort: "name", page: "2" })).rows[0].number, 21);
    assert.equal((await get({ sort: "name", page: "2" })).rows[0].business.name, "기업 21");
    assert.equal((await get({ page: "999" })).rows.length, 3);
    assert.equal((await get({ sort: "unknown", page: "NaN" })).page, 1);
    assert.equal((await get({ sort: "phone" })).rows[0].business.name, "기업 2");
    assert.equal((await get({ sort: "number", order: "desc", page: "2" })).rows[0].number, 23);
    assert.equal((await get({ mine: "1" }, user.id)).rows[0].business.contactPhone, "1");
    assert.equal((await get({ mine: "1" }, user.id)).totalCount, 1);
    await assert.rejects(get({ mine: "1" }), /로그인/);
    assert.equal((await get({ q: "기업 42" })).totalCount, 1);
    for (const sort of ["name", "category", "region", "address", "website", "phone", "number"]) {
      const all = await get({ sort, view: "all" });
      assert.equal(all.rows.length, 43);
      assert.deepEqual((await get({ sort, page: "2" })).rows, all.rows.slice(20, 40));
    }
  });

  await t.test("Edits can keep missing business fields but cannot clear existing or required new ones", async (t) => {
    const { submitBusiness, updateOwnedBusiness } = require("@/actions/business");
    const category = "edit-" + randomUUID();
    await prisma.businessCategory.create({ data: { name: category, slug: category } });
    t.after(async () => {
      await prisma.business.deleteMany({ where: { category } });
      await prisma.businessCategory.delete({ where: { name: category } });
    });
    const input = { name: "명부 기업", category, region: "미등록", address: "미등록", mapsUrl: "" };
    const map = "https://maps.google.com/?q=13.02,80.17";
    assert.match((await submitBusiness(input)).error, /구글 맵/);
    assert.match((await submitBusiness({ ...input, mapsUrl: map })).error, /연락처/);
    assert.match((await submitBusiness({ ...input, mapsUrl: map, contactPhone: ", ,", contactEmail: "，" })).error, /연락처/);
    const item = await prisma.business.create({
      data: { ...input, mapsUrl: null, description: "기존 별칭", hideContactPhone: true, hideContactEmail: true },
    });
    const edited = await updateOwnedBusiness(item.id, { ...input, website: "example.com" });
    assert.equal(edited.website, "example.com");
    assert.equal(edited.description, "기존 별칭");
    assert.equal(edited.mapsUrl, null);
    const mapped = await updateOwnedBusiness(item.id, { ...input, mapsUrl: map });
    assert.equal(mapped.lat, 13.02);
    assert.equal(mapped.lng, 80.17);
    assert.equal(mapped.contactPhone, null);
    assert.match((await updateOwnedBusiness(item.id, input)).error, /구글 맵/);
    const complete = await updateOwnedBusiness(item.id, { ...input, mapsUrl: map, contactEmail: "office@example.com" });
    assert.equal(complete.hideContactEmail, true);
    assert.equal(complete.contactEmail, "office@example.com");
    assert.match((await updateOwnedBusiness(item.id, { ...input, mapsUrl: map })).error, /연락처/);
    assert.equal((await prisma.business.findUniqueOrThrow({ where: { id: item.id } })).contactEmail, complete.contactEmail);
    const multiple = await updateOwnedBusiness(item.id, {
      ...input, mapsUrl: map, contactPhone: "123, +91 123 45, 010-2345", contactEmail: "a@example.com,b@example.com",
    });
    assert.equal(multiple.contactPhone, "123, +91 123 45, 010-2345");
    assert.equal(multiple.contactEmail, "a@example.com, b@example.com");
    assert.equal(multiple.hideContactPhone, true);
    assert.equal(multiple.hideContactEmail, true);
  });

  await t.test("Admin edits preserve omitted business privacy settings and honor explicit changes", async (t) => {
    const { businessForViewer } = require("@/lib/business-visibility");
    const { GET } = require("@/app/api/businesses/route");
    const category = "category-" + randomUUID();
    await prisma.businessCategory.create({ data: { name: category, slug: category } });
    t.after(async () => {
      await prisma.business.deleteMany({ where: { category } });
      await prisma.businessCategory.delete({ where: { name: category } });
    });
    const input = {
      name: "테스트 기업", category, region: "미등록", address: "Private road 11",
      ceoName: "대표", contactName: "담당자", contactTitle: "과장",
      contactPhone: "555-0100", contactEmail: "test@example.com",
    };
    const created = await admin.createBusiness({
      ...input, hideContactPerson: true, hideContactPhone: true, hideContactEmail: true,
      hideParentCompany: true, hideWebsite: true, hideAddress: true, hideMapsUrl: true,
    });
    const saved = await admin.updateBusiness(created.id, { ...input, name: "변경된 기업" });
    assert.equal(saved.name, "변경된 기업");
    assert.equal(saved.contactEmail, input.contactEmail);
    for (const key of Object.keys(created).filter((key) => key.startsWith("hide"))) {
      assert.equal(saved[key], created[key], key);
    }
    const response = await GET(new Request("http://localhost/api/businesses?category=" + category));
    const [api] = await response.json();
    const { getBusinesses } = require("@/lib/data");
    assert.equal((await getBusinesses({ category, q: "변경된" })).length, 1);
    for (const q of ["private ROAD", input.contactEmail, input.contactPhone, input.contactName, "%"]) {
      assert.equal((await getBusinesses({ category, q })).length, 0);
    }
    for (const item of [businessForViewer(saved), api]) {
      assert.equal(item.ceoName, input.ceoName);
      for (const key of ["contactName", "contactTitle", "contactEmail", "contactPhone", "phone"]) {
        assert.equal(item[key], null, key);
      }
    }
    const multiple = await admin.updateBusiness(created.id, {
      ...input, contactPhone: "  555-0100, ,+91 123 456, ", contactEmail: "test@example.com， office@example.com  ",
    });
    assert.equal(multiple.contactPhone, "555-0100, +91 123 456");
    assert.equal(multiple.phone, multiple.contactPhone);
    assert.equal(multiple.contactEmail, "test@example.com, office@example.com");
    assert.equal(businessForViewer(multiple).contactPhone, null);
    assert.equal(businessForViewer(multiple).contactEmail, null);
    const changed = await admin.updateBusiness(created.id, { ...input, hideContactEmail: false });
    assert.equal(businessForViewer(changed).contactEmail, input.contactEmail);
    assert.equal(businessForViewer(changed).contactPhone, null);
  });

  await t.test("Board filters precede pagination, stay within the board and also apply to all posts", async (t) => {
    const { getPostsByBoard } = require("@/lib/data");
    const slug = randomUUID();
    const board = await prisma.board.create({ data: { slug, name: "검색 테스트" } });
    t.after(() => prisma.board.delete({ where: { id: board.id } }));
    const other = await prisma.board.create({ data: { slug: randomUUID(), name: "다른 게시판" } });
    t.after(() => prisma.board.delete({ where: { id: other.id } }));
    const posts = Array.from({ length: 23 }, (_, i) => ({
      boardId: board.id, authorId: user.id, title: i === 22 ? "다른 글" : "안내 " + i,
      content: i === 0 ? "100%_Hello" : "본문", createdAt: new Date(2026, 3, i + 1),
    }));
    await prisma.post.createMany({ data: [...posts, { ...posts[0], boardId: other.id }] });
    const second = await getPostsByBoard(slug, 2, "안내");
    assert.equal(second.total, 22);
    assert.equal(second.firstNumber, 2);
    assert.deepEqual(second.posts.map((item) => item.title), ["안내 1", "안내 0"]);
    const all = await getPostsByBoard(slug, 2, "안내", true);
    assert.equal(all.totalPages, 1);
    assert.equal(all.posts.length, 22);
    assert.equal(all.firstNumber, 22);
    assert.equal((await getPostsByBoard(slug, 1, " REGression ")).total, 23);
    assert.equal((await getPostsByBoard(slug, 1, "%_hello")).total, 1);
    assert.equal((await getPostsByBoard(slug, 1, "%")).total, 1);
    assert.equal((await getPostsByBoard(slug, 1, "없는 검색어")).total, 0);
  });

  await t.test("Homepage separates the latest public announcements from news before applying limits", async (t) => {
    const { getNews, getNewsList, getNoticeHeadlines } = require("@/lib/data");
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
    assert.deepEqual(titles(await getNewsList("news", " cHennai ")), ["지역 소식"]);
    assert.deepEqual(titles(await getNewsList("news", "일반")), ["지역 소식"]);
    assert.deepEqual(titles(await getNewsList("notice", "본문")), titles(notices));
    assert.deepEqual(titles(await getNewsList("notice", "일정")), ["일정 변경", "[공지] 일정 안내"]);
    assert.deepEqual(await getNewsList("notice", "소식"), []);
    assert.deepEqual(await getNewsList("notice", "비공개"), []);
    assert.deepEqual(await getNewsList("news", "%"), []);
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

  await t.test("News editors can import a link, review the draft, save its cover and change or remove its source", async (t) => {
    const { Readable } = require("node:stream");
    const { getAdminNewsForEdit } = require("@/lib/admin-news");
    const { renderToStaticMarkup } = require("react-dom/server");
    const { default: NewsDetail } = require("@/app/(site)/news/[id]/page");
    const sourceUrl = "https://paper.example/news/view?idxno=123";
    const editor = { admin: { ...user, role: "CONTENT_ADMIN" } };
    const png = await require("sharp")({ create: { width: 12, height: 12, channels: 3, background: "#123456" } }).png().toBuffer();
    const request = t.mock.method(require("node:https"), "get", (url, options, respond) => {
      const image = url === "https://paper.example/news/photo.png";
      const body = image ? png : Buffer.from('<title>첸나이 뉴스</title><meta name="description" content="새 소식">' +
        '<meta property="og:image" content="photo.png">');
      respond(Object.assign(Readable.from([body]), {
        statusCode: 200, headers: { "content-type": image ? "image/png" : "text/html; charset=utf-8" },
      }));
      return new (require("node:events").EventEmitter)();
    });
    await assert.rejects(sessions.run({}, () => admin.importNewsLink(sourceUrl)), /Unauthorized/);
    await assert.rejects(sessions.run({ admin: { ...user, role: "EVENT_ADMIN" } },
      () => admin.importNewsLink(sourceUrl)), /Unauthorized/);
    assert.equal((await admin.importNewsLink("javascript:bad")).ok, false);
    assert.equal(request.mock.callCount(), 0);
    const draft = await sessions.run(editor, () => admin.importNewsLink(sourceUrl));
    assert.equal(draft.ok, true);
    assert.equal(draft.article.title, "첸나이 뉴스");
    assert.equal(draft.article.content, "<p>새 소식</p>");
    assert.match(draft.article.image, /^data:image\/webp;base64,/);
    assert.equal(await prisma.news.count({ where: { sourceUrl } }), 0);
    assert.equal(require("@/lib/s3").isS3Enabled(), false, "Use local media storage for tests");
    const previous = process.env.UPLOAD_ROOT;
    const root = mkdtempSync(join(tmpdir(), "ickoa-news-"));
    process.env.UPLOAD_ROOT = root;
    t.after(() => {
      if (previous === undefined) delete process.env.UPLOAD_ROOT;
      else process.env.UPLOAD_ROOT = previous;
      rmSync(root, { recursive: true, force: true });
    });
    const input = { title: "제목 수정", content: draft.article.content, region: "Chennai", category: "한인회", sourceUrl };
    const post = await sessions.run(editor, () => admin.createNews({ ...input, image: draft.article.image }));
    t.after(() => prisma.news.deleteMany({ where: { id: post.id } }));
    assert.match(post.image, /^\/uploads\/.+\.webp$/);
    assert.equal(readFileSync(join(root, post.image)).toString("ascii", 8, 12), "WEBP");
    assert.equal((await getAdminNewsForEdit(post.id, "news")).sourceUrl, sourceUrl);
    const detail = async () => renderToStaticMarkup(await NewsDetail({ params: Promise.resolve({ id: post.id }) }));
    const html = await detail();
    assert.ok(html.includes('href="' + sourceUrl + '"'));
    assert.match(html, /기사 원문 보기/);
    await assert.rejects(admin.updateNews(post.id, { ...input, sourceUrl: "javascript:bad" }), /기사 링크/);
    const changed = await admin.updateNews(post.id, { ...input, content: "", sourceUrl: "https://paper.example/new" });
    assert.equal(changed.sourceUrl, "https://paper.example/new");
    await admin.updateNews(post.id, { ...input, sourceUrl: "" });
    assert.doesNotMatch(await detail(), /기사 원문 보기/);
    await assert.rejects(admin.createNews({ ...input, sourceUrl: "", content: "" }), /내용/);
  });

  await t.test("Article dates order news before filtering and limiting across admin, public, API and home", async (t) => {
    const { getAdminNews, getAdminNewsForEdit } = require("@/lib/admin-news");
    const { getNews, getNewsList } = require("@/lib/data");
    const { GET, POST } = require("@/app/api/news/route");
    const { renderToStaticMarkup } = require("react-dom/server");
    const { default: NewsDetail } = require("@/app/(site)/news/[id]/page");
    t.mock.method(cache, "revalidateTag", () => {});
    const input = { category: "교민", region: "Chennai", title: "지역 뉴스", content: "소식" };
    const url = "https://example.org/api/news";
    const request = (newsDate) => new Request(url, { method: "POST", body: JSON.stringify({ ...input, newsDate }) });
    const ids = [];
    t.after(() => prisma.news.deleteMany({ where: { id: { in: ids } } }));
    for (const newsDate of ["2026-11-10", "2026-12-15", "2024-02-29"]) {
      const post = await admin.createNews({ ...input, newsDate });
      ids.push(post.id);
      assert.equal(noticeDateInput(post.createdAt), newsDate);
    }
    const response = await POST(request("2026-11-12"));
    assert.equal(response.status, 201);
    ids.push((await response.json()).id);
    const order = (rows) => rows.map(({ id }) => id);
    async function assertOrder(expected) {
      assert.deepEqual(order(await getAdminNews("news")), expected);
      assert.deepEqual(order(await getNewsList("news", "지역 뉴스")), expected);
      assert.deepEqual(order(await getNews(2, "news")), expected.slice(0, 2));
      assert.deepEqual(order(await (await GET(new Request(url))).json()), expected);
    }
    await assertOrder([ids[1], ids[3], ids[0], ids[2]]);
    const moved = await admin.updateNews(ids[2], { ...input, newsDate: "2026-12-18" });
    assert.equal(noticeDateInput((await getAdminNewsForEdit(moved.id, "news")).createdAt), "2026-12-18");
    const detail = await NewsDetail({ params: Promise.resolve({ id: moved.id }) });
    assert.match(renderToStaticMarkup(detail), /dateTime="2026-12-18"/i);
    await assert.rejects(admin.updateNews(moved.id, { ...input, newsDate: "2026-02-29" }), /등록일/);
    assert.equal((await POST(request("2026-02-29"))).status, 400);
    const edited = await admin.updateNews(moved.id, { ...input, content: "본문만 변경" });
    assert.deepEqual(edited.createdAt, moved.createdAt);
    await assertOrder([ids[2], ids[1], ids[3], ids[0]]);
  });

  await t.test("Notice editor assigns its category and refreshes the public and admin lists", async (t) => {
    const { getNoticeHeadlines } = require("@/lib/data");
    const { getAdminNews } = require("@/lib/admin-news");
    const input = { type: "notice", title: "정기 총회", content: "본문", region: "Chennai" };
    revalidatePath.mock.resetCalls();
    invalidate.mock.resetCalls();
    const post = await admin.createNews(input);
    t.after(() => prisma.news.deleteMany({ where: { id: post.id } }));
    assert.equal(post.createdById, user.id);
    assert.equal((await getMyContent()).entries.find((e) => e.id === post.id).kind, "공지사항");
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

  await t.test("A notice retains editable tables, header cells and merged cells after saving", async (t) => {
    const { renderToStaticMarkup } = require("react-dom/server");
    const { default: NewsDetail } = require("@/app/(site)/news/[id]/page");
    const { getAdminNewsForEdit } = require("@/lib/admin-news");
    const content = '<table style="width: 465pt;"><thead><tr><th scope="col" colspan="2" ' +
      'style="background-color: rgb(217, 226, 243); text-align: center;">안건</th></tr></thead>' +
      '<tbody><tr><td rowspan="2" style="border: 1px solid black;">회의</td><td>개회</td></tr>' +
      '<tr><td>폐회</td></tr></tbody></table>';
    const input = { type: "notice", title: "회의 일정", region: "Chennai", content };
    const { id } = await admin.createNews(input);
    t.after(() => prisma.news.deleteMany({ where: { id } }));
    assert.equal((await getAdminNewsForEdit(id, "notice")).content, content);
    const changed = content.replace("개회", "개회 인사");
    await admin.updateNews(id, { ...input, content: changed });
    const page = await NewsDetail({ params: Promise.resolve({ id }) });
    assert.ok(renderToStaticMarkup(page).includes(changed));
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
    assert.equal(adminEvent.createdById, user.id);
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

  await t.test("Root edits and deletes another author's content while unrelated members are refused", async (t) => {
    const { updateSiteEvent, deleteSiteEvent } = require("@/actions/events");
    const { updatePost, deleteOwnPost, moderateComment } = require("@/actions/community");
    const { updateSiteGuide, deleteSiteGuide } = require("@/actions/guides");
    const { getEventViewer } = require("@/lib/event-viewer");
    const author = await prisma.user.create({ data: { name: "작성자" } });
    const stranger = await prisma.user.create({ data: { name: "root" } });
    const board = await prisma.board.create({ data: { name: "권한", slug: randomUUID() } });
    const category = await prisma.guideCategory.create({ data: { name: randomUUID(), slug: randomUUID() } });
    const root = (fn) => sessions.run({ admin: { ...user, loginId: "root" } }, fn);
    const unrelated = (fn) => sessions.run({ site: stranger }, fn);
    const input = { title: "행사", description: "본문", date: "2020-01-01T10:00", location: "첸나이", maxAttendees: 20 };
    const event = await sessions.run({ site: author }, () => createSiteEvent(input));
    const guide = await prisma.guide.create({ data: {
      title: "안내", category: category.name, region: "Chennai", content: "내용", createdById: author.id,
    } });
    const post = await prisma.post.create({ data: {
      title: "원문", content: "글", boardId: board.id, authorId: author.id,
    } });
    t.after(async () => {
      await prisma.board.delete({ where: { id: board.id } });
      await prisma.event.deleteMany({ where: { id: event.id } });
      await prisma.guide.deleteMany({ where: { id: guide.id } });
      await prisma.guideCategory.delete({ where: { id: category.id } });
      await prisma.user.deleteMany({ where: { id: { in: [author.id, stranger.id] } } });
    });
    const comment = await prisma.comment.create({ data: { postId: post.id, authorId: author.id, content: "댓글" } });
    const reply = await prisma.comment.create({ data: { postId: post.id, authorId: stranger.id, content: "답글", parentId: comment.id } });
    const edit = () => updatePost(post.id, "변경", "수정 내용");
    const editEvent = () => updateSiteEvent(event.id, { ...input, title: "변경된 행사" });
    const editGuide = () => updateSiteGuide(guide.id, { title: "새 안내", category: category.name, content: "내용" });
    for (const fn of [edit, editEvent, editGuide, () => deleteSiteEvent(event.id), () => deleteOwnPost(post.id),
      () => deleteSiteGuide(guide.id), () => moderateComment(comment.id, { remove: true })]) {
      await assert.rejects(unrelated(fn), /Forbidden/);
    }
    assert.equal((await root(() => getEventViewer(event.id))).canEdit(author.id), true);
    await root(edit);
    await root(editEvent);
    await root(editGuide);
    const own = await sessions.run({ site: author }, getMyContent);
    assert.deepEqual(own.entries.map((e) => e.id).sort(), [event.id, guide.id, post.id, comment.id].sort());
    assert.equal(own.entries.find((e) => e.id === event.id).title, "변경된 행사");
    assert.ok(own.destinations.every(({ href }) => !href.startsWith("/admin/")));
    assert.ok(!(await root(getMyContent)).entries.some((e) => e.id === event.id));
    const other = await unrelated(getMyContent);
    assert.deepEqual(other.entries.map((e) => e.id), [reply.id]);
    assert.ok(other.entries[0].editHref.endsWith("#comment-" + reply.id));
    assert.equal(await sessions.run({}, getMyContent), null);
    await unrelated(() => moderateComment(reply.id, { content: "본인이 수정한 답글" }));
    await assert.rejects(unrelated(() => moderateComment(comment.id, { content: "수정 불가" })), /Forbidden/);
    const changed = await prisma.post.findUniqueOrThrow({ where: { id: post.id } });
    assert.equal(changed.title, "변경");
    assert.equal(changed.authorId, author.id);
    assert.equal((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).createdById, author.id);
    await root(() => moderateComment(reply.id, { content: "수정한 답글" }));
    await root(() => moderateComment(comment.id, { remove: true }));
    const saved = await prisma.comment.findUniqueOrThrow({ where: { id: reply.id } });
    assert.equal(saved.parentId, null);
    assert.equal(saved.content, "수정한 답글");
    await root(() => deleteOwnPost(post.id));
    await root(() => deleteSiteEvent(event.id));
    await root(() => deleteSiteGuide(guide.id));
    assert.equal(await prisma.post.count({ where: { id: post.id } }), 0);
    assert.equal(await prisma.event.count({ where: { id: event.id } }), 0);
    assert.equal(await prisma.guide.count({ where: { id: guide.id } }), 0);
  });

  await t.test("Golf tournaments require the full application and keep one seat for multiple preferred slots", async (t) => {
    const { getOwnedEventRoster } = require("@/lib/event-roster");
    const { usesGolfForm, golfSlots } = require("@/lib/golf-registration");
    const { updateSiteEvent } = require("@/actions/events");
    const { POST: register } = require("@/app/api/events/route");
    const { GET: download } = require("@/app/api/events/[id]/attendees/route");
    const input = { title: "제 5회 한인 골프대회 & 신년회", description: "골프 경기", location: "Chennai", date: "2099-01-23T06:30", maxAttendees: 10 };
    assert.equal(usesGolfForm("한인 골프 대회", "AUTO"), true);
    assert.equal(usesGolfForm("한인 골프대회", "STANDARD"), false);
    assert.equal(usesGolfForm("교민 모임", "GOLF"), true);
    assert.equal(usesGolfForm("교민 모임", "AUTO"), false);
    const { id } = await createSiteEvent(input);
    const players = await Promise.all([1, 2, 3].map((i) => prisma.user.create({ data: { name: "선수" + i } })));
    t.after(async () => {
      await prisma.event.deleteMany({ where: { id } });
      await prisma.user.deleteMany({ where: { id: { in: players.map((person) => person.id) } } });
    });
    const basic = { name: "신청자", phone: "95000-10000", email: "player@example.com" };
    const data = { ...basic, gender: "여성", kakaoId: " golf-kakao ", preferredSlots: [...golfSlots],
      feeConfirmed: "예", tngfMember: "예", consent: "예" };
    const apply = (index, fields) => sessions.run({ site: players[index] }, () => register(new Request("http://localhost/api/events", {
      method: "POST", body: JSON.stringify({ eventId: id, ...fields }),
    })));
    for (const invalid of [{ email: "" }, { gender: "?" }, { kakaoId: " " }, { preferredSlots: [] },
      { preferredSlots: ["11:00"] }, { preferredSlots: [golfSlots[0], golfSlots[0]] }, { feeConfirmed: false },
      { tngfMember: "" }, { consent: undefined, registrationForm: "STANDARD" }]) {
      assert.equal((await apply(0, { ...data, ...invalid })).status, 400);
    }
    assert.equal((await getOwnedEventRoster(id)).attendees.length, 0);
    const accepted = await apply(0, data);
    assert.equal(accepted.status, 201);
    assert.equal((await accepted.json()).qrDataUrl, (await (await apply(0, {})).json()).qrDataUrl);
    assert.equal((await apply(1, { ...data, preferredSlots: [golfSlots[1]], tngfMember: "아니요" })).status, 201);
    const roster = await getOwnedEventRoster(id);
    assert.equal(roster.hasGolf, true);
    assert.equal(roster.attendees.length, 2);
    const member = roster.attendees.find((person) => person.golf.tngfMember === "예").golf;
    assert.equal(member.kakaoId, "golf-kakao");
    assert.equal(member.feeInr, 6500);
    assert.deepEqual(member.preferredSlots, golfSlots);
    assert.equal(roster.attendees.find((p) => p.golf.tngfMember === "아니요").golf.feeInr, 8000);
    assert.equal(await sessions.run({ site: players[0] }, () => getOwnedEventRoster(id)), null);
    await updateSiteEvent(id, { ...input, registrationForm: "STANDARD" });
    assert.equal((await apply(2, { name: "일반", phone: basic.phone })).status, 201);
    const updated = await getOwnedEventRoster(id);
    assert.equal(updated.hasGolf, true);
    assert.equal(updated.attendees.find((p) => p.name === "일반").golf, null);
    const workbook = await download(new Request("http://localhost/"), { params: Promise.resolve({ id }) });
    assert.equal(workbook.status, 200);
    assert.ok((await workbook.arrayBuffer()).byteLength > 1000);
  });

  await t.test("Only the creator can read, download or check in the roster, even when root edits the event", async (t) => {
    const { GET: download } = require("@/app/api/events/[id]/attendees/route");
    const { EventRoster } = require("@/components/events/event-roster");
    const { POST: apply } = require("@/app/api/events/route");
    const { updateSiteEvent } = require("@/actions/events");
    const owner = await prisma.user.create({ data: { name: "행사 담당" } });
    const applicant = await prisma.user.create({ data: { name: "회원" } });
    const admin = await prisma.user.create({ data: { name: "행사 관리자", role: "EVENT_ADMIN" } });
    const asOwner = (fn) => sessions.run({ site: owner }, fn);
    const data = { title: "신청 명단", location: "Chennai", description: "안내", date: "2099-12-31T10:00", maxAttendees: 10 };
    const event = await asOwner(() => createSiteEvent(data));
    const other = await asOwner(() => createSiteEvent({ ...data, title: "다른 행사" }));
    t.after(async () => {
      await prisma.event.deleteMany({ where: { id: { in: [event.id, other.id] } } });
      await prisma.user.deleteMany({ where: { id: { in: [owner.id, applicant.id, admin.id] } } });
    });
    const getList = (id = event.id) => download(new Request("http://localhost/api/events/" + id + "/attendees"), { params: Promise.resolve({ id }) });
    assert.equal((await asOwner(() => getList())).status, 200);
    const contact = { name: "홍길동", phone: "+91 99999 00000", email: "contact@example.com" };
    const response = await sessions.run({ site: applicant }, () => apply(new Request("http://localhost/api/events", {
      method: "POST", body: JSON.stringify({ eventId: event.id, ...contact }),
    })));
    assert.equal(response.status, 201);
    const encoded = (await response.json()).qrDataUrl.split(",")[1];
    const { data: pixels, info } = await require("sharp")(Buffer.from(encoded, "base64")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const decoded = require("jsqr")(new Uint8ClampedArray(pixels), info.width, info.height);
    assert.ok(decoded?.data);
    const check = (action, eventId = event.id) => POST(new Request("http://localhost/api/events/checkin", {
      method: "POST", body: JSON.stringify({ qrCode: decoded.data, action, eventId }),
    }));
    await updateSiteEvent(event.id, { ...data, title: "변경한 행사" });
    for (const session of [{}, { site: applicant }, { site: user }, { admin: user }, { admin }, { site: admin }, { site: applicant, admin: user }]) {
      await sessions.run(session, async () => {
        assert.equal(await EventRoster({ event }), null);
        const forbidden = await getList();
        assert.equal(forbidden.status, 403);
        assert.doesNotMatch(await forbidden.text(), /홍길동|99999|contact@/);
        for (const action of ["verify", "checkin"]) {
          const result = await check(action);
          assert.ok([401, 404].includes(result.status));
          assert.doesNotMatch(await result.text(), /홍길동|99999|contact@/);
        }
      });
    }
    await asOwner(async () => {
      assert.equal((await check("checkin", other.id)).status, 404);
      const preview = await check("verify");
      assert.deepEqual(await preview.json(), { name: contact.name, event: { title: "변경한 행사" }, checkedIn: false });
      assert.equal((await EventRoster({ event })).props.attendees[0].checkedIn, false);
      assert.equal((await check("checkin")).status, 200);
      assert.equal((await check("verify").then((r) => r.json())).checkedIn, true);
      assert.equal((await check("checkin")).status, 400);
      const file = await getList();
      assert.equal(file.status, 200);
      assert.match(file.headers.get("cache-control"), /no-store/);
      assert.match(decodeURIComponent(file.headers.get("content-disposition")), /2099-12-31_변경한 행사_참가신청자\.xlsx/);
      assert.match(file.headers.get("content-type"), /spreadsheetml/);
      const bytes = Buffer.from(await file.arrayBuffer());
      assert.equal(bytes.readUInt32LE(0), 0x04034b50);
      assert.ok(bytes.includes(Buffer.from("xl/worksheets/sheet1.xml")));
    });
  });

  await t.test("Event owners can schedule, close and reopen registration, keeping one seat and QR per member", async (t) => {
    const { POST: register, GET: publicEvents } = require("@/app/api/events/route");
    const { updateSiteEvent } = require("@/actions/events");
    const { getEventViewer } = require("@/lib/event-viewer");
    const { EventRoster } = require("@/components/events/event-roster");
    const people = await Promise.all(Array.from({ length: 4 }, (_, i) =>
      prisma.user.create({ data: { name: "회원 " + i, email: randomUUID() + "@example.com" } })));
    const [owner, ...members] = people;
    const as = (person, task) => sessions.run(person ? { site: person, user: person } : {}, task);
    const input = {
      title: "참가 신청 테스트", location: "Chennai", description: "모임 안내",
      date: "2099-05-01T10:00", maxAttendees: 1, registrationOpensAt: "2099-04-01T09:00",
    };
    const { id } = await as(owner, () => createSiteEvent(input));
    t.after(async () => {
      await prisma.event.deleteMany({ where: { id } });
      await prisma.user.deleteMany({ where: { id: { in: people.map((person) => person.id) } } });
    });
    const event = await prisma.event.findUniqueOrThrow({ where: { id } });
    assert.equal(event.createdById, owner.id);
    const details = { name: "  신청자  ", phone: "+91 99999 00000", email: "" };
    const apply = (person, info = details) => as(person, () => register(new Request("http://localhost/api/events", {
      method: "POST", body: JSON.stringify({ eventId: id, ...info }),
    })));
    const open = { ...input, registrationOpensAt: "", registrationClosesAt: "", registrationMode: "AUTO" };
    const change = (fields) => as(owner, () => updateSiteEvent(id, { ...open, ...fields }));
    await assert.rejects(as(members[0], () => updateSiteEvent(id, open)), /Forbidden/);
    assert.equal((await apply(null)).status, 401);
    assert.equal((await apply(members[0])).status, 409);
    await change({ registrationClosesAt: "2000-01-01T00:00" });
    assert.equal((await apply(members[0])).status, 409);
    await change({ registrationMode: "CLOSED" });
    assert.equal((await apply(members[0])).status, 409);
    await change({ registrationMode: "ENDED" });
    assert.match((await (await apply(members[0])).json()).error, /종료/);
    await change({});
    for (const invalid of [{}, { ...details, name: " " }, { ...details, phone: "abc" }, { ...details, email: "bad" }]) {
      assert.equal((await apply(members[0], invalid)).status, 400);
    }
    const results = await Promise.all(members.map((member) => apply(member)));
    assert.deepEqual(results.map((res) => res.status).sort(), [201, 409, 409]);
    const index = results.findIndex((res) => res.status === 201);
    const winner = members[index];
    const personal = await as(winner, getMyContent);
    assert.deepEqual(personal.registrations.map((r) => r.id), [id]);
    assert.equal(personal.entries.length, 0);
    const qr = (await results[index].json()).qrDataUrl;
    assert.match(qr, /^data:image\/png;base64,/);
    const png = await require("sharp")(Buffer.from(qr.split(",")[1], "base64")).metadata();
    assert.equal(png.format, "png");
    assert.equal(png.width, png.height);
    assert.ok(png.width >= 512);
    assert.equal(await prisma.eventRegistration.count({ where: { eventId: id } }), 1);
    await change({ registrationMode: "CLOSED" });
    assert.equal((await (await apply(winner, {})).json()).qrDataUrl, qr);
    assert.equal((await as(winner, () => getEventViewer(id))).registered.has(id), true);
    assert.equal(await as(winner, () => EventRoster({ event })), null);
    const roster = await as(owner, () => EventRoster({ event }));
    assert.equal(roster.props.attendees[0].name, "신청자");
    assert.equal(roster.props.attendees[0].phone, details.phone);
    assert.equal(roster.props.attendees[0].email, null);
    assert.ok(!(await (await publicEvents()).text()).includes(details.phone));

    await admin.updateEvent(id, { ...open, maxAttendees: 2 });
    const second = members[(index + 1) % members.length];
    const twice = await Promise.all([1, 2].map(() => apply(second, { ...details, email: "attendee@example.com" })));
    assert.deepEqual(twice.map((response) => response.status).sort(), [200, 201]);
    assert.equal((await twice[0].json()).qrDataUrl, (await twice[1].json()).qrDataUrl);
    assert.match((await change({ maxAttendees: 1 })).error, /2명/);
    assert.match((await admin.updateEvent(id, open)).error, /2명/);
    assert.equal((await prisma.event.findUniqueOrThrow({ where: { id } })).maxAttendees, 2);
  });

  await t.test("Album translation requires an editor and a valid title", async () => {
    const { POST } = require("@/app/api/admin/gallery/translate/route");
    const request = (title) => POST(new Request("http://localhost/api/admin/gallery/translate", {
      method: "POST", body: JSON.stringify({ title }),
    }));
    assert.equal((await sessions.run({}, () => request("사진전"))).status, 401);
    assert.equal((await sessions.run({ site: { ...user, role: "MEMBER" } }, () => request("사진전"))).status, 401);
    for (const value of [" ", null, 12, "가".repeat(301)]) assert.equal((await request(value)).status, 400);
    const response = await sessions.run({ admin: { ...user, role: "CONTENT_ADMIN" } }, () => request("Chennai"));
    assert.deepEqual(await response.json(), { titleEn: "Chennai" });
  });

  await t.test("Gallery creates a multi-photo album in order, reuses the first cover and appends more images", async (t) => {
    const { isS3Enabled } = require("@/lib/s3");
    if (isS3Enabled()) return t.skip("Only run against local upload storage");
    const { serveUploadedFile } = require("@/lib/serve-upload");
    const category = await prisma.galleryCategory.create({ data: { name: "Upload", slug: randomUUID() } });
    const previous = process.env.UPLOAD_ROOT;
    const root = mkdtempSync(join(tmpdir(), "ickoa-album-"));
    process.env.UPLOAD_ROOT = root;
    t.after(async () => {
      if (previous === undefined) delete process.env.UPLOAD_ROOT;
      else process.env.UPLOAD_ROOT = previous;
      rmSync(root, { recursive: true, force: true });
      await prisma.galleryAlbum.deleteMany({ where: { category: category.slug } });
      await prisma.galleryCategory.delete({ where: { id: category.id } });
    });
    const form = new FormData();
    form.set("category", category.slug);
    form.set("title", "Album test");
    const photo = (data) => new File([data], "image.png", { type: "image/png" });
    for (const data of ["one", "two", "three"]) form.append("photos", photo(data));
    const album = await admin.createGalleryAlbum(form);
    assert.equal(album.createdById, user.id);
    assert.equal((await gallery.getGalleryAlbums(undefined, user.id))[0].mine, true);
    assert.equal((await gallery.getGalleryAlbums())[0].mine, false);
    assert.ok((await getMyContent()).entries.some((e) => e.id === album.id && e.kind === "갤러리"));
    const created = await gallery.getGalleryAlbumBySlug(album.slug);
    assert.equal(created.photos.length, 3);
    assert.equal(created.cover, created.photos[0].src);
    assert.equal(new Set(created.photos.map((p) => p.src)).size, 3);
    for (const [preview] of [await gallery.getGalleryAlbums(), await gallery.getGalleryAlbumPreviews()]) {
      assert.equal(preview.photoCount, 3);
      assert.equal(preview.cover, created.cover);
      assert.equal("photos" in preview, false);
    }
    const extra = new FormData();
    extra.set("albumId", album.id);
    extra.append("photos", photo("four"));
    extra.append("photos", photo("five"));
    assert.equal((await admin.addGalleryPhoto(extra)).count, 2);
    const saved = await gallery.getGalleryAlbumBySlug(album.slug);
    const data = await Promise.all(saved.photos.map(async ({ src }) =>
      (await serveUploadedFile("uploads", [src.split("/").pop()])).text()));
    assert.deepEqual(data, ["one", "two", "three", "four", "five"]);
    form.append("photos", new File(["bad"], "bad.txt", { type: "text/plain" }));
    await assert.rejects(admin.createGalleryAlbum(form), /JPEG/);
    assert.equal(await prisma.galleryAlbum.count({ where: { category: category.slug } }), 1);
    form.delete("photos");
    form.set("coverUrl", "/old-cover.jpg");
    assert.equal((await admin.createGalleryAlbum(form)).cover, "/old-cover.jpg");
  });

  await t.test("Gallery orders by album date before limiting, breaks ties by creation time and reorders edits", async (t) => {
    const category = await prisma.galleryCategory.create({ data: { name: "Dates", slug: randomUUID() } });
    t.after(async () => {
      await prisma.galleryAlbum.deleteMany({ where: { category: category.slug } });
      await prisma.galleryCategory.delete({ where: { id: category.id } });
    });
    async function create(title, date) {
      const form = new FormData();
      form.set("category", category.slug);
      form.set("title", title);
      form.set("albumDate", date);
      form.set("coverUrl", "/photo.jpg");
      return admin.createGalleryAlbum(form);
    }
    const older = await create("Older", "2024-02-29");
    await create("First", "2026-02-01");
    const latest = await create("Second", "2026-02-01");
    await assert.rejects(create("Invalid", "2026-02-29"), /앨범 날짜/);
    const titles = (albums) => albums.map((item) => item.title);
    assert.deepEqual(titles(await gallery.getGalleryAlbums()), ["Second", "First", "Older"]);
    assert.deepEqual(titles(await gallery.getAllGalleryAlbumsAdmin()), ["Second", "First", "Older"]);
    assert.deepEqual(titles(await gallery.getGalleryAlbumPreviews(1)), [latest.title]);
    const edited = await admin.updateGalleryAlbum(older.id, { title: older.title, albumDate: "2026-03-10" });
    assert.equal(edited.createdAt.getTime(), older.createdAt.getTime());
    assert.equal((await gallery.getGalleryAlbumBySlug(older.slug)).albumDate, "2026-03-10");
    assert.deepEqual(titles(await gallery.getGalleryAlbumPreviews(2)), ["Older", "Second"]);
    assert.deepEqual(titles(await gallery.getAllGalleryAlbumsAdmin()), ["Older", "Second", "First"]);
  });

  await t.test("Gallery uploads mixed files in order, streams video ranges and rejects invalid or reused uploads", async (t) => {
    if (require("@/lib/s3").isS3Enabled()) return t.skip("Only run against local upload storage");
    const { appendGalleryMedia } = require("@/lib/send-gallery-media");
    const { PART_BYTES } = require("@/lib/upload-size");
    const { GET } = require("@/app/uploads/[...path]/route");
    const category = await prisma.galleryCategory.create({ data: { name: "Video", slug: randomUUID() } });
    const previous = process.env.UPLOAD_ROOT;
    const root = mkdtempSync(join(tmpdir(), "ickoa-video-"));
    process.env.UPLOAD_ROOT = root;
    t.after(async () => {
      if (previous === undefined) delete process.env.UPLOAD_ROOT;
      else process.env.UPLOAD_ROOT = previous;
      rmSync(root, { recursive: true, force: true });
      await prisma.galleryAlbum.deleteMany({ where: { category: category.slug } });
      await prisma.galleryCategory.delete({ where: { id: category.id } });
    });
    const mixed = new FormData();
    mixed.set("category", category.slug);
    mixed.set("title", "Movie");
    const bad = new File(["not a video"], "video.mp4", { type: "video/mp4" });
    await assert.rejects(appendGalleryMedia(mixed, [bad], () => {}), /동영상 전송/);
    const video = new File([Buffer.from([0,0,0,20]), "ftypisom", new Uint8Array(PART_BYTES)], "clip.mp4", { type: "video/mp4" });
    const still = new File(["still"], "image.jpg", { type: "image/jpeg" });
    await appendGalleryMedia(mixed, [video, still], () => {});
    const album = await admin.createGalleryAlbum(mixed);
    assert.match(album.cover, /\.mp4$/);
    await assert.rejects(admin.createGalleryAlbum(mixed));
    const extra = new FormData();
    extra.set("albumId", album.id);
    const webm = new File([Buffer.from("1a45dfa3","hex"), "    webm"], "test.webm", { type: "video/webm" });
    await appendGalleryMedia(extra, [webm], () => {});
    assert.equal((await admin.addGalleryPhoto(extra)).count, 1);
    const result = await gallery.getGalleryAlbumBySlug(album.slug);
    assert.deepEqual(result.photos.map((photo) => photo.src.split(".").pop()), ["mp4", "jpg", "webm"]);
    const stream = (range) => GET(new Request("http://localhost" + album.cover, { headers: { range } }),
      { params: Promise.resolve({ path: [album.cover.split("/").pop()] }) });
    const response = await stream("bytes=4-7");
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("content-type"), "video/mp4");
    assert.equal(response.headers.get("content-range"), "bytes 4-7/" + video.size);
    assert.equal(await response.text(), "ftyp");
    assert.equal((await stream("bytes=" + video.size + "-")).status, 416);
    await admin.deleteGalleryPhoto(result.photos[0].id);
    assert.equal((await gallery.getGalleryAlbumBySlug(album.slug)).cover, result.photos[1].src);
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
    assert.equal((await gallery.getGalleryAlbums())[0].cover, "/next.jpg");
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

  await t.test("Automatic WebP covers are cached, survive cold reads, and respect publication", async (t) => {
    const { GET } = require("@/app/api/magazine-cover/[slug]/route");
    const { getMagazineCover } = require("@/lib/magazine-cover");
    const root = mkdtempSync(join(tmpdir(), "ickoa-preview-"));
    const previous = process.env.UPLOAD_ROOT;
    process.env.UPLOAD_ROOT = root;
    t.after(() => {
      if (previous === undefined) delete process.env.UPLOAD_ROOT;
      else process.env.UPLOAD_ROOT = previous;
      rmSync(root, { recursive: true, force: true });
    });
    const pdf = "/magazine/dynamic-korean-vol16.pdf";
    const cover = (slug, url) => GET(new Request("http://localhost/api/magazine-cover/" + slug +
      "?v=" + encodeURIComponent(url)), { params: Promise.resolve({ slug }) });
    assert.equal((await cover("vol-16", "/magazine/other.pdf")).status, 404);
    assert.equal(await getMagazineCover("https://example.org/bad.pdf"), null);
    const tool = spawnSync(process.env.PDFTOPPM_PATH || "pdftoppm", ["-v"], { windowsHide: true });
    if (tool.error?.code === "ENOENT") return t.skip("Install poppler-utils for cover rendering");
    const pair = await Promise.all([cover("vol-16", pdf), cover("vol-16", pdf)]);
    assert.equal(pair[0].headers.get("content-type"), "image/webp");
    const preview = Buffer.from(await pair[0].arrayBuffer());
    assert.equal(preview.toString("ascii", 8, 12), "WEBP");
    assert.deepEqual(preview, Buffer.from(await pair[1].arrayBuffer()));
    assert.equal(readdirSync(join(root, ".magazine-covers")).length, 1);
    const form = new FormData();
    form.set("volume", "234");
    form.set("publishedAt", "2026-12");
    form.set("pdf", new File([readFileSync("public" + pdf)], "new.pdf", { type: "application/pdf" }));
    const issue = await admin.createMagazineIssue(form);
    t.after(() => prisma.magazineIssue.delete({ where: { id: issue.id } }));
    assert.equal(readdirSync(join(root, ".magazine-covers")).length, 2);
    rmSync(join(root, issue.pdfUrl));
    assert.deepEqual(Buffer.from(await (await cover(issue.slug, issue.pdfUrl)).arrayBuffer()), preview);
    await admin.toggleMagazinePublished(issue.id, false);
    const denied = await sessions.run({}, () => cover(issue.slug, issue.pdfUrl));
    assert.equal(denied.status, 404);
    assert.equal((await cover(issue.slug, issue.pdfUrl)).headers.get("cache-control"), "private, no-store");
  });

  await t.test("Bundled magazine exists on a fresh DB, but cannot replace a hidden issue", async (t) => {
    const magazineTitle = "다이나믹 코리안 첸나이 한인회보";
    assert.equal(await prisma.magazineIssue.count(), 0);
    assert.deepEqual((await magazine.getHomeMagazineIssues()).map((issue) => issue.volume), [16]);
    assert.equal((await magazine.getLatestMagazineIssue()).id, "vol-16");
    assert.equal((await magazine.getLatestMagazineIssue()).title, magazineTitle);
    const issue = await prisma.magazineIssue.create({
      data: { slug: "vol-16", volume: 16, publishedAt: "2023-12", coverImage: "/cover.jpg", pdfUrl: "/test.pdf" },
    });
    t.after(() => prisma.magazineIssue.delete({ where: { id: issue.id } }));
    assert.equal((await magazine.getLatestMagazineIssue()).pdfUrl, "/test.pdf");
    assert.equal((await magazine.getLatestMagazineIssue()).coverImage, "/cover.jpg");
    assert.equal((await magazine.getLatestMagazineIssue()).title, magazineTitle);
    await prisma.magazineIssue.update({
      where: { id: issue.id },
      data: { title: "한인회보", coverImage: "/magazine/dynamic-korean-cover-vol17.png" },
    });
    assert.equal((await magazine.getMagazineIssue("vol-16")).coverImage, "");
    assert.equal((await magazine.getLatestMagazineIssue()).coverImage, "");
    assert.equal((await magazine.getPublishedMagazineIssues())[0].coverImage, "");
    assert.equal((await magazine.getPublishedMagazineIssues())[0].title, magazineTitle);
    await prisma.magazineIssue.update({ where: { id: issue.id }, data: { title: "창립 특집호" } });
    assert.equal((await magazine.getMagazineIssue("vol-16")).title, "창립 특집호");
    invalidate.mock.resetCalls();
    await admin.toggleMagazinePublished(issue.id, false);
    assert.equal(invalidate.mock.callCount(), 1);
    assert.deepEqual(await magazine.getPublishedMagazineIssues(), []);
    assert.deepEqual(await magazine.getHomeMagazineIssues(), []);
    assert.equal(await magazine.getMagazineIssue("vol-16"), null);
    assert.equal(await magazine.getLatestMagazineIssue(), null);
    await admin.toggleMagazinePublished(issue.id, true);
    assert.equal((await magazine.getPublishedMagazineIssues())[0].pdfUrl, "/test.pdf");
  });

  await t.test("Homepage shows up to four published issues in descending volume order without limiting the archive", async (t) => {
    const rows = [8, 26, 7, 2, 1, 30].map((volume) => ({
      slug: "vol-" + volume, volume, title: "특집 " + volume, publishedAt: "2010-03",
      pdfUrl: "/issue-" + volume + ".pdf", coverImage: volume === 8 ? "/cover.jpg" : "",
      published: volume !== 30,
    }));
    const where = { slug: { in: rows.map((row) => row.slug) } };
    await prisma.magazineIssue.createMany({ data: rows });
    t.after(() => prisma.magazineIssue.deleteMany({ where }));

    const home = await magazine.getHomeMagazineIssues();
    assert.deepEqual(home.map((issue) => issue.volume), [26, 8, 7, 2]);
    assert.equal(home[0].pdfUrl, "/issue-26.pdf");
    assert.equal(home[1].id, "vol-8");
    assert.equal(home[1].coverImage, "/cover.jpg");
    assert.equal(home[1].title, "특집 8");
    assert.ok(!("sections" in home[0]));
    assert.equal((await magazine.getPublishedMagazineIssues()).length, 5);

    await prisma.magazineIssue.updateMany({ where: { ...where, volume: { gt: 7 } }, data: { published: false } });
    assert.deepEqual((await magazine.getHomeMagazineIssues()).map((issue) => issue.volume), [7, 2, 1]);
  });

  await t.test("Admins can save a split PDF with an independent cover and read the full file", async (t) => {
    const { isS3Enabled } = require("@/lib/s3");
    if (isS3Enabled()) return t.skip("Only run against local upload storage");
    const { MAX_PDF_BYTES, PDF_PART_BYTES } = require("@/lib/magazine-size");
    const { sendMagazinePdf } = require("@/lib/send-magazine-pdf");
    const { appendMagazinePart, finishMagazinePdf } = require("@/lib/magazine-upload");
    const { GET } = require("@/app/api/magazine/[file]/route");
    const previous = process.env.UPLOAD_ROOT;
    const root = mkdtempSync(join(tmpdir(), "ickoa-large-pdf-"));
    process.env.UPLOAD_ROOT = root;
    t.after(() => {
      if (previous === undefined) delete process.env.UPLOAD_ROOT;
      else process.env.UPLOAD_ROOT = previous;
      rmSync(root, { recursive: true, force: true });
    });
    const id = randomUUID();
    const chunk = new File(["%PDF-1.7"], "sample.pdf");
    assert.equal(MAX_PDF_BYTES, 200 * 1024 * 1024);
    await assert.rejects(appendMagazinePart(user.id, id, MAX_PDF_BYTES + 1, 0, chunk));
    await assert.rejects(appendMagazinePart(user.id, id, chunk.size, 1, chunk));
    await assert.rejects(appendMagazinePart(user.id, id, 3, 0, new File(["bad"], "bad.pdf")));
    const size = PDF_PART_BYTES + 13;
    const bytes = Buffer.alloc(PDF_PART_BYTES, 32);
    bytes.write("%PDF-1.7");
    const first = new File([bytes], "first");
    const form = new FormData();
    form.set("pdfId", id);
    form.set("pdfSize", String(size));
    await appendMagazinePart(user.id, id, size, 0, first);
    await assert.rejects(finishMagazinePdf(user.id, form), /Incomplete/);
    const next = new File(["1234567890123"], "next");
    await assert.rejects(appendMagazinePart("other", id, size, PDF_PART_BYTES, next));
    await appendMagazinePart(user.id, id, size, PDF_PART_BYTES, next);
    await finishMagazinePdf(user.id, form);
    await assert.rejects(finishMagazinePdf(user.id, form));

    const total = process.env.TEST_FULL_PDF ? MAX_PDF_BYTES : size;
    const blank = new Blob([Buffer.alloc(PDF_PART_BYTES, 65)]);
    const parts = [first];
    for (let offset = PDF_PART_BYTES; offset < total; offset += PDF_PART_BYTES) {
      parts.push(blank.slice(0, total - offset));
    }
    const pdf = new File(parts, "issue.pdf", { type: "application/pdf" });
    const progress = [];
    assert.equal(await sendMagazinePdf(pdf, form, (value) => progress.push(value)), undefined);
    assert.equal(progress.length, Math.ceil(total / PDF_PART_BYTES) + 1);
    assert.equal(progress.at(-1), 100);
    assert.equal(form.has("pdf"), false);
    form.set("volume", "89");
    form.set("publishedAt", "2026-12");
    form.set("cover", new File(["cover"], "cover.png", { type: "image/png" }));
    const saved = await admin.createMagazineIssue(form);
    t.after(() => prisma.magazineIssue.delete({ where: { id: saved.id } }));
    assert.equal(saved.createdById, user.id);
    assert.equal((await magazine.getPublishedMagazineIssues(undefined, user.id))[0].mine, true);
    assert.ok((await getMyContent()).entries.some((e) => e.id === saved.id && e.kind === "한인회보"));
    assert.match(saved.coverImage, /\.png$/);
    const response = await GET(new Request("http://localhost" + saved.pdfUrl, {
      headers: { range: "bytes=-8" },
    }), { params: Promise.resolve({ file: saved.pdfUrl.split("/").pop() }) });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("content-range"), `bytes ${total - 8}-${total - 1}/${total}`);
    assert.equal(await response.text(), "AAAAAAAA");

    const edit = new FormData();
    edit.set("volume", "89");
    edit.set("publishedAt", "2027-01");
    edit.set("title", "수정된 회보");
    const sameFile = await admin.updateMagazineIssue(saved.id, edit);
    assert.equal(sameFile.pdfUrl, saved.pdfUrl);
    assert.equal(sameFile.coverImage, saved.coverImage);
    assert.equal(sameFile.published, true);
    assert.equal((await magazine.getMagazineIssue(saved.slug)).title, "수정된 회보");
    assert.equal(await sendMagazinePdf(chunk, edit, () => {}), undefined);
    const replacement = await admin.updateMagazineIssue(saved.id, edit);
    assert.notEqual(replacement.pdfUrl, saved.pdfUrl);
    assert.equal(replacement.coverImage, saved.coverImage);
    assert.equal(replacement.id, saved.id);
    assert.equal((await magazine.getLatestMagazineIssue()).pdfUrl, replacement.pdfUrl);
  });

  await t.test("A PDF-only issue needs no default image and is readable immediately after upload", async (t) => {
    const { isS3Enabled } = require("@/lib/s3");
    if (isS3Enabled()) return t.skip("Only run against local upload storage");
    const { GET } = require("@/app/api/magazine/[file]/route");
    const previous = process.env.UPLOAD_ROOT;
    const root = mkdtempSync(join(tmpdir(), "ickoa-issue-"));
    process.env.UPLOAD_ROOT = root;
    t.after(() => {
      if (previous === undefined) delete process.env.UPLOAD_ROOT;
      else process.env.UPLOAD_ROOT = previous;
      rmSync(root, { recursive: true, force: true });
    });
    const form = new FormData();
    form.set("volume", "1");
    form.set("publishedAt", "2002-02");
    form.set("pdf", new File(["%PDF-1.7"], "한인회보", { type: "application/pdf" }));
    const issue = await admin.createMagazineIssue(form);
    t.after(() => prisma.magazineIssue.delete({ where: { id: issue.id } }));
    assert.equal(issue.coverImage, "");
    assert.match(issue.pdfUrl, /^\/magazine\/[\w.-]+\.pdf$/);
    const response = await GET(new Request("http://localhost" + issue.pdfUrl), {
      params: Promise.resolve({ file: issue.pdfUrl.split("/").pop() }),
    });
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "%PDF-1.7");

    const edit = new FormData();
    edit.set("volume", "1");
    edit.set("publishedAt", "2002-10");
    edit.set("title", "첸나이 한인회보 창간호");
    edit.set("subtitle", "2002년 10월");
    edit.set("editorNote", "첫 발행");
    edit.set("coverUrl", "/magazine/cover.jpg");
    await admin.toggleMagazinePublished(issue.id, false);
    const updated = await admin.updateMagazineIssue(issue.id, edit);
    assert.equal(updated.pdfUrl, issue.pdfUrl);
    assert.equal(updated.published, false);
    assert.equal(updated.publishedAt, "2002-10");
    assert.equal(updated.title, "첸나이 한인회보 창간호");
    assert.equal(updated.coverImage, "/magazine/cover.jpg");
    assert.equal(updated.editorNote, "첫 발행");
    const second = await prisma.magazineIssue.create({
      data: { volume: 2, slug: "vol-2", publishedAt: "2003-04", pdfUrl: "/two.pdf", coverImage: "" },
    });
    t.after(() => prisma.magazineIssue.delete({ where: { id: second.id } }));
    edit.set("volume", "2");
    assert.match((await admin.updateMagazineIssue(issue.id, edit)).error, /이미 등록/);
    edit.set("volume", "3");
    edit.delete("coverUrl");
    edit.set("pdf", new File(["bad"], "broken.pdf", { type: "application/pdf" }));
    assert.match((await admin.updateMagazineIssue(issue.id, edit)).error, /PDF/);
    const unchanged = await prisma.magazineIssue.findUniqueOrThrow({ where: { id: issue.id } });
    assert.equal(unchanged.pdfUrl, issue.pdfUrl);
    assert.equal(unchanged.volume, 1);
    edit.set("pdf", new File(["%PDF-1.5"], "replacement.pdf", { type: "application/pdf" }));
    const replaced = await admin.updateMagazineIssue(issue.id, edit);
    assert.equal(replaced.slug, "vol-3");
    assert.equal(replaced.coverImage, "/magazine/cover.jpg");
    assert.notEqual(replaced.pdfUrl, issue.pdfUrl);
    assert.equal(replaced.published, false);
    edit.delete("pdf");
    edit.set("coverUrl", "");
    edit.set("editorNote", "");
    const automatic = await admin.updateMagazineIssue(issue.id, edit);
    assert.equal(automatic.coverImage, "");
    assert.equal(automatic.editorNote, "");
    assert.equal(automatic.pdfUrl, replaced.pdfUrl);
    assert.equal(await prisma.magazineIssue.count(), 2);
  });
});
