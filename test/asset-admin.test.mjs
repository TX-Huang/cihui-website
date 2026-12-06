// 素材管理後台。規格：docs/asset-admin.md（測試名稱開頭的編號就是規格的編號）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { SLOTS, NOT_REPLACEABLE } from "../js/asset-slots.js";
import { coverCrop, mimeFor, hasTransparency, needsAlphaWarning, encodedProblem, galleryFull, galleryThumb, MAX_BYTES } from "../js/asset-image.js";
import { createAssetStore } from "../js/asset-store.js";
import { loadScript } from "./fake-sheet.mjs";
import { FakeGitHub } from "./fake-github.mjs";

const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");
const bytes = (f) => readFileSync(new URL(f, root));

// ── 讀圖檔頭：寬、高、有沒有透明 ──
function imageInfo(b) {
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    const kind = b.toString("ascii", 12, 16);
    if (kind === "VP8X") return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1, alpha: (b[20] & 0x10) !== 0 };
    if (kind === "VP8L") {
      const v = b.readUInt32LE(21);
      return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1, alpha: ((v >> 28) & 1) === 1 };
    }
    if (kind === "VP8 ") return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff, alpha: false };
  }
  if (b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG") {
    const type = b[25];
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: type === 4 || type === 6 || b.includes(Buffer.from("tRNS")) };
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i < b.length; ) {
      const marker = b[i + 1];
      const len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xc3) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5), alpha: false };
      i += 2 + len;
    }
  }
  return null;
}

// ── A. 能換哪些圖 ──
test("A1. 每個圖位有路徑、中文名稱、哪一頁、寬高、去背；路徑不重複、檔案都在", () => {
  assert.ok(SLOTS.length >= 10); // 2026-12-06 舊首頁拿掉後剩 13 個圖位
  const seen = new Set();
  for (const s of SLOTS) {
    assert.match(s.path, /^assets\/[a-z0-9_/-]+\.(webp|png|jpg)$/, s.path);
    assert.match(s.label, /[一-鿿]/, `${s.path} 要有中文名稱`);
    assert.match(s.page, /[一-鿿]/, `${s.path} 要寫在哪一頁`);
    assert.ok(Number.isInteger(s.w) && Number.isInteger(s.h), s.path);
    assert.equal(typeof s.alpha, "boolean", s.path);
    assert.ok(!seen.has(s.path), `重複 ${s.path}`);
    seen.add(s.path);
    assert.ok(existsSync(new URL(s.path, root)), `${s.path} 不在 repo 裡`);
  }
});

const webFiles = () => [
  ...readdirSync(root).filter((f) => /\.(html|css)$/.test(f)),
  ...readdirSync(new URL("js/", root)).filter((f) => f.endsWith(".js") && !f.startsWith("asset-")).map((f) => `js/${f}`),
  "h/index.html"
];
const notReplaceable = (path) => NOT_REPLACEABLE.find((n) => n.match.test(path));

test("A2. 網站用到的每一張 assets 圖，不是圖位就是寫了理由的「不能換」", () => {
  const used = new Set();
  for (const f of webFiles()) for (const m of read(f).matchAll(/assets\/[A-Za-z0-9_./-]+?\.(webp|png|jpg|mp4)/g)) used.add(m[0]);
  assert.ok(used.size >= 10, "掃得到圖"); // 2026-12-06 舊首頁拿掉後剩 13 張
  const slotPaths = new Set(SLOTS.map((s) => s.path));
  const missing = [...used].filter((p) => !slotPaths.has(p) && !notReplaceable(p));
  assert.deepEqual(missing, [], "這些圖沒列進 js/asset-slots.js");
});

test("A3. 不能換的：動畫拼圖檔（旁邊有 .json）、影片；每一條都寫理由，而且不在圖位裡", () => {
  for (const n of NOT_REPLACEABLE) assert.match(n.why, /[一-鿿]{4,}/);
  for (const p of ["assets/birds/bluebird-fly.webp", "assets/phoenix2/fly.webp", "assets/elements/fenghuolun.webp", "assets/koi/red.webp", "assets/opening/opening-1080.mp4"]) {
    assert.ok(notReplaceable(p), `${p} 應該是不能換`);
  }
  for (const s of SLOTS) {
    assert.ok(!notReplaceable(s.path), `${s.path} 同時在圖位和不能換`);
    const json = s.path.replace(/\.\w+$/, ".json");
    assert.ok(!existsSync(new URL(json, root)), `${s.path} 旁邊有 ${json}：是拼圖檔`);
  }
});

test("A4. 圖位記的寬高、去背，跟 repo 裡的檔案一樣", () => {
  for (const s of SLOTS) {
    const info = imageInfo(bytes(s.path));
    assert.ok(info, `${s.path} 讀不出檔頭`);
    assert.deepEqual({ w: s.w, h: s.h, alpha: s.alpha }, info, s.path);
  }
});

// ── B. 換圖（瀏覽器這邊的計算） ──
test("B1. 置中裁切填滿圖位；格式跟原檔一樣", () => {
  const wide = coverCrop(4000, 3000, 1536, 1024); // 原圖比較高：左右不切、上下切
  assert.equal(wide.sx, 0);
  assert.equal(wide.sw, 4000);
  assert.ok(Math.abs(wide.sh - 4000 / 1.5) < 1);
  assert.ok(Math.abs(wide.sy - (3000 - 4000 / 1.5) / 2) < 1);
  const tall = coverCrop(1000, 1000, 180, 900); // 原圖比較寬：上下不切、左右切
  assert.equal(tall.sy, 0);
  assert.equal(tall.sh, 1000);
  assert.ok(Math.abs(tall.sw - 200) < 1 && Math.abs(tall.sx - 400) < 1);
  assert.equal(mimeFor("assets/a.webp"), "image/webp");
  assert.equal(mimeFor("assets/a.jpg"), "image/jpeg");
  assert.equal(mimeFor("assets/a.png"), "image/png");
});

test("B2. 去背圖位換到沒有透明的圖要警告；不是去背圖位不用", () => {
  const opaque = new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255]);
  const clear = new Uint8ClampedArray([1, 2, 3, 255, 0, 0, 0, 0]);
  assert.equal(hasTransparency(opaque), false);
  assert.equal(hasTransparency(clear), true);
  assert.equal(needsAlphaWarning({ alpha: true }, false), true);
  assert.equal(needsAlphaWarning({ alpha: true }, true), false);
  assert.equal(needsAlphaWarning({ alpha: false }, false), false);
});

test("B3/B4. 太大、瀏覽器存不出那種格式 → 不送", () => {
  assert.equal(MAX_BYTES, 3 * 1024 * 1024);
  assert.equal(encodedProblem({ path: "assets/a.webp", type: "image/webp", size: 1000 }), null);
  assert.equal(encodedProblem({ path: "assets/a.webp", type: "image/webp", size: MAX_BYTES + 1 }), "too big");
  assert.equal(encodedProblem({ path: "assets/a.webp", type: "image/png", size: 1000 }), "no webp");
  assert.equal(encodedProblem({ path: "assets/a.jpg", type: "image/jpeg", size: 1000 }), null);
});

test("E2. 相簿照片：大圖長邊最多 1800、不放大；小圖高 480", () => {
  assert.deepEqual(galleryFull(4000, 3000), { w: 1800, h: 1350 });
  assert.deepEqual(galleryFull(3000, 4000), { w: 1350, h: 1800 });
  assert.deepEqual(galleryFull(800, 600), { w: 800, h: 600 });
  assert.deepEqual(galleryThumb(1800, 1350), { w: 640, h: 480 });
});

// ── C～E. Apps Script（tools/asset-sheet.gs）在假的試算表 + 假的 GitHub 上真的跑 ──
const b64 = (buf) => Buffer.from(buf).toString("base64");
const WEBP = (tag) => b64(Buffer.concat([Buffer.from("RIFF\0\0\0\0WEBPVP8 "), Buffer.from(tag)]));
const PNG = (tag) => b64(Buffer.concat([Buffer.from([0x89]), Buffer.from("PNG\r\n\x1a\n"), Buffer.from(tag)]));
const JPG = (tag) => b64(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(tag)]));

function setup(opts = {}) {
  const gh = new FakeGitHub({
    "index.html": "<html>",
    "js/main.js": "code",
    "assets/bg.webp": Buffer.from(WEBP("old-bg"), "base64"),
    "assets/logo.png": Buffer.from(PNG("old-logo"), "base64"),
    "assets/top.jpg": Buffer.from(JPG("old-top"), "base64"),
    "assets/birds/bird.webp": Buffer.from(WEBP("sprite"), "base64"),
    "assets/birds/bird.json": "{}",
    "assets/raw/x.webp": Buffer.from(WEBP("raw"), "base64"),
    "assets/gallery/albums.json": "[]",
    ...opts.files
  });
  const gs = loadScript({ github: gh, ...opts });
  const pw = "apw";
  return { gh, gs, pw, post: (data) => gs.post({ password: pw, ...data }), log: () => gs.sheets.get("素材紀錄")?.rows ?? [] };
}

test("C1. 要素材密碼（不是光明燈密碼）；錯 10 次鎖 10 分鐘；沒設密碼、沒設金鑰都不能用", () => {
  const { gs, gh } = setup();
  assert.deepEqual(gs.post({ action: "assetLogin", password: "apw" }), { ok: true });
  assert.equal(gs.post({ action: "assetLogin", password: "pw" }).error, "password", "光明燈的密碼不行");
  for (let i = 0; i < 9; i++) gs.post({ action: "assetLogin", password: "x" });
  assert.equal(gs.post({ action: "assetLogin", password: "apw" }).error, "locked");
  assert.equal(gh.commitCount(), 0);

  const none = setup({ assetPassword: "" });
  assert.equal(none.gs.post({ action: "assetLogin", password: "" }).error, "no password");
  const noToken = setup({ token: null });
  assert.equal(noToken.post({ action: "assetReplace", path: "assets/bg.webp", data: WEBP("new") }).error, "no token");
});

test("C2. 只能換 repo 裡已經有的 assets 圖；raw、gallery、拼圖檔、其他路徑都拒絕", () => {
  const { post, gh } = setup();
  const bad = ["js/main.js", "index.html", "assets/raw/x.webp", "assets/gallery/albums.json", "assets/../js/main.js", "assets/birds/bird.webp", "/assets/bg.webp", "assets/BG.webp"];
  for (const path of bad) {
    const out = post({ action: "assetReplace", path, data: WEBP("evil") });
    assert.equal(out.ok, false, path);
    assert.equal(out.error, "bad path", path);
  }
  assert.equal(post({ action: "assetReplace", path: "assets/nope.webp", data: WEBP("x") }).error, "not found");
  assert.equal(gh.commitCount(), 0);
  assert.equal(gh.text("js/main.js"), "code");
});

test("C3. 內容要真的是那種格式、不能超過 4 MB", () => {
  const { post, gh } = setup();
  assert.equal(post({ action: "assetReplace", path: "assets/bg.webp", data: PNG("x") }).error, "bad image");
  assert.equal(post({ action: "assetReplace", path: "assets/logo.png", data: WEBP("x") }).error, "bad image");
  assert.equal(post({ action: "assetReplace", path: "assets/top.jpg", data: "not base64 at all!" }).error, "bad image");
  const huge = Buffer.concat([Buffer.from("RIFF\0\0\0\0WEBPVP8 "), Buffer.alloc(4 * 1024 * 1024)]);
  assert.equal(post({ action: "assetReplace", path: "assets/bg.webp", data: b64(huge) }).error, "too big");
  assert.equal(gh.commitCount(), 0);
});

test("C4. 換圖＝一個 commit；中間 main 被別人 push 過 → 回 busy，不蓋掉別人的", () => {
  const { post, gh } = setup();
  const out = post({ action: "assetReplace", path: "assets/bg.webp", data: WEBP("new-bg"), note: "換天空" });
  assert.equal(out.ok, true);
  assert.equal(gh.commitCount(), 1);
  assert.equal(b64(gh.bytes("assets/bg.webp")), WEBP("new-bg"));
  assert.match(gh.commits.get(gh.head).message, /assets\/bg\.webp/);
  assert.ok(gh.calls.every((c) => c.auth === "Bearer secret-token"));
  assert.doesNotMatch(JSON.stringify(out), /secret-token/, "金鑰不會回給網頁");

  gh.beforePatch = () => gh.externalPush("js/main.js", "someone else");
  const busy = post({ action: "assetReplace", path: "assets/logo.png", data: PNG("new-logo") });
  assert.equal(busy.error, "busy");
  assert.equal(gh.text("js/main.js"), "someone else", "別人的 push 還在");
  assert.equal(b64(gh.bytes("assets/logo.png")), PNG("old-logo"), "這次沒有寫進去");
  assert.equal(post({ action: "assetReplace", path: "assets/logo.png", data: PNG("new-logo") }).ok, true, "再按一次就好");
  assert.equal(gh.text("js/main.js"), "someone else");
});

test("C5. 每次改動在「素材紀錄」寫一列：時間、動作、路徑、檔案前後版本、commit、備註", () => {
  const { post, gh, log } = setup();
  const before = gh.files().get("assets/bg.webp");
  post({ action: "assetReplace", path: "assets/bg.webp", data: WEBP("new-bg"), note: "換天空" });
  const [header, row] = log();
  assert.deepEqual(header, ["時間", "動作", "路徑", "檔案", "commit", "備註"]);
  assert.equal(row[1], "換圖");
  assert.equal(row[2], "assets/bg.webp");
  assert.deepEqual(JSON.parse(row[3]), [{ path: "assets/bg.webp", from: before, to: gh.files().get("assets/bg.webp") }]);
  assert.equal(row[4], gh.head);
  assert.equal(row[5], "換天空");
});

test("D1/D3. 換回：檔案回到改之前、一個 commit、紀錄寫「換回」", () => {
  const { post, gh, log } = setup();
  post({ action: "assetReplace", path: "assets/bg.webp", data: WEBP("new-bg") });
  const hist = post({ action: "assetHistory" });
  assert.equal(hist.rows.length, 1);
  assert.equal(hist.rows[0].canRevert, true);
  assert.equal(post({ action: "assetRevert", row: hist.rows[0].row }).ok, true);
  assert.equal(b64(gh.bytes("assets/bg.webp")), WEBP("old-bg"));
  assert.equal(gh.commitCount(), 2);
  assert.equal(log().at(-1)[1], "換回");
});

test("D2. 之後又改過同一個檔 → 不能換回；先換回比較新的那次就可以", () => {
  const { post, gh } = setup();
  post({ action: "assetReplace", path: "assets/bg.webp", data: WEBP("v2") });
  post({ action: "assetReplace", path: "assets/bg.webp", data: WEBP("v3") });
  const [first, second] = post({ action: "assetHistory" }).rows.sort((a, b) => a.row - b.row);
  assert.equal(first.canRevert, false);
  assert.equal(post({ action: "assetRevert", row: first.row }).error, "changed later");
  assert.equal(b64(gh.bytes("assets/bg.webp")), WEBP("v3"));
  assert.equal(post({ action: "assetRevert", row: second.row }).ok, true);
  assert.equal(post({ action: "assetRevert", row: first.row }).ok, true);
  assert.equal(b64(gh.bytes("assets/bg.webp")), WEBP("old-bg"));
  assert.equal(post({ action: "assetRevert", row: 999 }).error, "not found");
});

const photo = (tag) => ({ full: WEBP(`full-${tag}`), thumb: WEBP(`thumb-${tag}`), w: 1800, h: 1200 });

test("E3. 加照片：新相簿、檔名由 Apps Script 給、跟 albums.json 一起一個 commit", () => {
  const { post, gh } = setup();
  const out = post({ action: "albumAdd", title: "瑤池金母聖誕", date: "農曆七月十八", photos: [photo(1), photo(2)] });
  assert.equal(out.ok, true);
  assert.equal(gh.commitCount(), 1);
  const albums = JSON.parse(gh.text("assets/gallery/albums.json"));
  assert.equal(albums.length, 1);
  const a = albums[0];
  assert.match(a.id, /^[a-z0-9]{1,20}$/);
  assert.equal(a.title, "瑤池金母聖誕");
  assert.equal(a.date, "農曆七月十八");
  assert.equal(a.photos.length, 2);
  for (const p of a.photos) {
    assert.match(p.src, new RegExp(`^assets/gallery/${a.id}/[0-9a-f]{8}\\.webp$`));
    assert.equal(p.thumb, p.src.replace(".webp", "-t.webp"));
    assert.deepEqual([p.w, p.h, p.alt], [1800, 1200, ""]);
    assert.ok(gh.bytes(p.src) && gh.bytes(p.thumb));
  }
  assert.equal(post({ action: "albumAdd", albumId: a.id, photos: [photo(3)] }).ok, true, "加到同一本");
  assert.equal(JSON.parse(gh.text("assets/gallery/albums.json"))[0].photos.length, 3);
  assert.equal(post({ action: "albumAdd", title: "x", photos: [{ ...photo(4), full: PNG("x") }] }).error, "bad image");
  assert.equal(post({ action: "albumAdd", title: "x", photos: Array.from({ length: 11 }, (_, i) => photo(i)) }).error, "too many");
  assert.equal(post({ action: "albumAdd", albumId: "nope", photos: [photo(5)] }).error, "not found");
  assert.equal(post({ action: "albumAdd", title: "", photos: [photo(6)] }).error, "missing");
  assert.equal(post({ action: "albumList" }).albums.length, 1);
});

test("E4. 改名稱日期、刪一張照片（兩個檔都刪）、調順序；刪掉的能換回", () => {
  const { post, gh } = setup();
  post({ action: "albumAdd", title: "甲", date: "", photos: [photo(1), photo(2)] });
  post({ action: "albumAdd", title: "乙", date: "", photos: [photo(3)] });
  let albums = JSON.parse(gh.text("assets/gallery/albums.json"));
  const [a, b] = albums;
  assert.equal(post({ action: "albumEdit", albumId: a.id, title: "甲改", date: "三月" }).ok, true);
  assert.equal(post({ action: "albumMove", albumId: b.id, dir: -1 }).ok, true);
  albums = JSON.parse(gh.text("assets/gallery/albums.json"));
  assert.deepEqual(albums.map((x) => x.title), ["乙", "甲改"]);
  assert.equal(albums[1].date, "三月");
  const gone = a.photos[0];
  assert.equal(post({ action: "albumRemovePhoto", albumId: a.id, src: gone.src }).ok, true);
  assert.equal(gh.bytes(gone.src), null);
  assert.equal(gh.bytes(gone.thumb), null);
  assert.equal(JSON.parse(gh.text("assets/gallery/albums.json"))[1].photos.length, 1);
  const last = post({ action: "assetHistory" }).rows.sort((x, y) => y.row - x.row)[0];
  assert.equal(last.action, "相簿刪照片");
  assert.equal(post({ action: "assetRevert", row: last.row }).ok, true);
  assert.ok(gh.bytes(gone.src) && gh.bytes(gone.thumb));
  assert.equal(JSON.parse(gh.text("assets/gallery/albums.json"))[1].photos.length, 2);
  assert.equal(post({ action: "albumRemovePhoto", albumId: a.id, src: "assets/gallery/x/nope.webp" }).error, "not found");
});

test("E5. 相簿 id 'dojo' 是「道場照片」，第一次加照片時自己建；關於我們頁會顯示它", () => {
  const { post, gh } = setup();
  assert.equal(post({ action: "albumAdd", albumId: "dojo", photos: [photo(1)] }).ok, true);
  const dojo = JSON.parse(gh.text("assets/gallery/albums.json")).find((x) => x.id === "dojo");
  assert.equal(dojo.title, "道場照片");
  const about = read("about.html");
  assert.match(about, /id="dojoPhotos"/);
  assert.match(read("js/page.js"), /dojoPhotos/);
  assert.match(read("js/page.js"), /loadAlbums\(\)/, "讀的是相簿同一份 albums.json");
});

test("E1. 相簿頁讀 assets/gallery/albums.json（不再寫死在 js/gallery.js）", () => {
  assert.deepEqual(JSON.parse(read("assets/gallery/albums.json")), []);
  assert.match(read("js/gallery.js"), /albums\.json/);
  assert.doesNotMatch(read("js/gallery.js"), /export const ALBUMS\s*=/);
  assert.ok(!existsSync(new URL("tools/prep_gallery.py", root)), "改用後台加照片，舊的產生器拿掉（免得蓋掉後台加的）");
});

// ── F. 管理頁 ──
test("F1/F2/F3. 管理頁：不給搜尋、獨立的密碼記憶、三個分頁、送出後說 1～2 分鐘", () => {
  const html = read("asset-admin.html");
  assert.match(html, /<meta name="robots" content="noindex"/);
  assert.match(html, /src="js\/asset-admin-view\.js"/);
  for (const tab of ["換圖", "相簿", "紀錄"]) assert.match(html, new RegExp(`>${tab}<`));
  const view = read("js/asset-admin-view.js");
  assert.match(view, /cihui-asset-admin-password/, "跟光明燈的密碼分開記");
  assert.match(view, /sessionStorage|sessionStore\(\)/);
  assert.match(view, /1～2 分鐘/);
});

test("F4. ?demo=1 試用：不碰 GitHub、不碰試算表，密碼 1234", async () => {
  const box = new Map();
  const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
  const s = createAssetStore({ url: "", storage });
  assert.equal(s.demo, true);
  assert.equal((await s.login("x")).error, "password");
  assert.equal((await s.login("1234")).ok, true);
  assert.equal((await s.replace("1234", "assets/bg-yaochi.webp", WEBP("x"), "")).ok, true);
  assert.equal((await s.albumAdd("1234", { title: "試", date: "", photos: [photo(1)] })).ok, true);
  assert.equal((await s.albums("1234")).albums.length, 1);
  assert.equal((await s.history("1234")).rows.length, 2);
});

test("安全：網頁的檔裡沒有 GitHub 金鑰、不直接打 GitHub API", () => {
  for (const f of [...webFiles(), "js/asset-admin-view.js", "js/asset-store.js", "js/asset-image.js", "asset-admin.html"]) {
    const text = read(f);
    assert.doesNotMatch(text, /ghp_|github_pat_|api\.github\.com|GITHUB_TOKEN/, f);
  }
});
