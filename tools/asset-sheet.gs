// 素材管理後台 ↔ GitHub。規格 docs/asset-admin.md，測試 test/asset-admin.test.mjs（用 test/fake-github.mjs 真的跑這個檔）。
// 跟 lamp-sheet.gs 放在同一個 Apps Script 專案：共用 answer、locked、tab、cell、readSettings、MAX_TRIES。
//
// 怎麼開通（使用者自己做，大約 10 分鐘）：
// 1. GitHub → Settings → Developer settings → Fine-grained tokens → 產生一把：
//    Repository access 只選 TX-Huang/cihui-website；Permissions 只開 Contents：Read and write。
// 2. Apps Script 編輯器：左邊「檔案」旁的 ＋ → 指令碼 → 取名 asset-sheet → 貼上這整個檔。lamp-sheet.gs 也換成新版。
// 3. 左邊齒輪「專案設定」→ 最下面「指令碼屬性」→ 新增：屬性 GITHUB_TOKEN，值貼上那把金鑰。
// 4. 部署 → 管理部署作業 → 鉛筆 → 版本選「新版本」→ 部署（會多問一次「連線到外部服務」，按允許）。
// 5. 試算表「設定」分頁的「素材密碼」那一列，B 欄打一個密碼（跟光明燈的密碼不同）。

const ASSET_API = "https://api.github.com/repos/TX-Huang/cihui-website/git/";
const ASSET_LOG = "素材紀錄";
const ASSET_LOG_HEADER = ["時間", "動作", "路徑", "檔案", "commit", "備註"];
const ASSET_MAX_BYTES = 4 * 1024 * 1024;
const ASSET_HISTORY_ROWS = 200;
const ALBUMS_PATH = "assets/gallery/albums.json";
const ALBUM_MAX_PHOTOS = 10;
const ALBUM_ID = /^[a-z0-9]{1,20}$/;
const DOJO_ALBUM = { id: "dojo", title: "道場照片" };
// assets/ 底下的圖；raw（原始檔，不上網站）、gallery（相簿走自己的動作）不行；不能有 .. 或大寫
const REPLACEABLE = /^assets\/(?!raw\/|gallery\/)[a-z0-9][a-z0-9_-]*(\/[a-z0-9][a-z0-9_-]*)*\.(webp|png|jpg)$/;

function assetFail(code) {
  throw { assetError: code };
}

function assetPasswordProblem(typed) {
  const cache = CacheService.getScriptCache();
  const tries = Number(cache.get("asset-bad-tries") || 0);
  if (tries >= MAX_TRIES) return "locked";
  const saved = String(readSettings()["素材密碼"] || "").trim();
  if (!saved) return "no password";
  if (String(typed || "") === saved) {
    cache.remove("asset-bad-tries");
    return null;
  }
  cache.put("asset-bad-tries", String(tries + 1), 600);
  return "password";
}

// doPost 先問這裡：是素材後台的動作就處理，不是就回 null
function assetAction(data) {
  const handlers = {
    assetLogin: () => ({}),
    assetReplace,
    assetHistory,
    assetRevert,
    albumList,
    albumAdd,
    albumEdit,
    albumRemovePhoto,
    albumMove,
    textList,
    textSave
  };
  if (!Object.prototype.hasOwnProperty.call(handlers, data.action)) return null;
  return locked(() => {
    try {
      const problem = assetPasswordProblem(data.password);
      if (problem) return answer({ ok: false, error: problem });
      return answer(Object.assign({ ok: true }, handlers[data.action](data)));
    } catch (err) {
      if (err && err.assetError) return answer({ ok: false, error: err.assetError });
      throw err;
    }
  });
}

// ── GitHub ──
function github(method, route, body) {
  const token = PropertiesService.getScriptProperties().getProperty("GITHUB_TOKEN");
  if (!token) assetFail("no token");
  const opts = {
    method: method,
    muteHttpExceptions: true,
    headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }
  };
  if (body) {
    opts.contentType = "application/json";
    opts.payload = JSON.stringify(body);
  }
  const res = UrlFetchApp.fetch(ASSET_API + route, opts);
  const code = res.getResponseCode();
  if (code === 422 && route === "refs/heads/main") assetFail("busy"); // 中間有人 push：不蓋掉（規格 C4）
  if (code >= 300) assetFail("github");
  return JSON.parse(res.getContentText());
}

// main 現在的樣子：{ head, tree, files: { 路徑: blob 代號 } }
function snapshot() {
  const head = github("get", "ref/heads/main").object.sha;
  const tree = github("get", "commits/" + head).tree.sha;
  const listing = github("get", "trees/" + tree + "?recursive=1");
  if (listing.truncated) assetFail("github");
  const files = {};
  listing.tree.forEach((e) => {
    if (e.type === "blob") files[e.path] = e.sha;
  });
  return { head: head, tree: tree, files: files };
}

// 一次改動＝一個 commit。changes：{ path, data: base64 } 或 { path, sha } 或 { path, remove: true }
function commitChanges(snap, changes, message) {
  const entries = changes.map((c) => {
    const sha = c.remove ? null : c.sha || github("post", "blobs", { content: c.data, encoding: "base64" }).sha;
    return { path: c.path, mode: "100644", type: "blob", sha: sha };
  });
  const tree = github("post", "trees", { base_tree: snap.tree, tree: entries }).sha;
  const commit = github("post", "commits", { message: message, tree: tree, parents: [snap.head] }).sha;
  github("patch", "refs/heads/main", { sha: commit, force: false });
  return { commit: commit, files: entries.map((e) => ({ path: e.path, from: snap.files[e.path] || "", to: e.sha || "" })) };
}

function logAsset(action, path, done, note) {
  tab(ASSET_LOG, ASSET_LOG_HEADER).appendRow([new Date(), action, path, JSON.stringify(done.files), done.commit, cell(note || "")]);
}

function change(action, path, snap, changes, note) {
  const done = commitChanges(snap, changes, "素材後台：" + action + " " + path + (note ? "（" + note + "）" : ""));
  logAsset(action, path, done, note);
  return { commit: done.commit };
}

// 檔頭要跟副檔名合（規格 C3）；回傳原本的 base64
function imageData(b64, ext) {
  const text = String(b64 || "");
  if (!text || text.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(text)) assetFail("bad image");
  if ((text.length / 4) * 3 > ASSET_MAX_BYTES + 3) assetFail("too big");
  const b = Utilities.base64Decode(text.slice(0, 16)).map((x) => x & 255); // Apps Script 的位元組有正負號
  const ascii = (from, to) => String.fromCharCode.apply(null, b.slice(from, to));
  const ok =
    ext === "webp" ? ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP" : ext === "png" ? b[0] === 0x89 && ascii(1, 4) === "PNG" : ext === "jpg" ? b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff : false;
  if (!ok) assetFail("bad image");
  return text;
}

const cleanText = (v) => String(v == null ? "" : v).trim().slice(0, 40);

// ── 換圖（規格 C2～C5） ──
function assetReplace(data) {
  const path = String(data.path || "");
  if (!REPLACEABLE.test(path)) assetFail("bad path");
  const ext = path.split(".").pop();
  const content = imageData(data.data, ext);
  const snap = snapshot();
  if (!snap.files[path]) assetFail("not found");
  if (snap.files[path.replace(/\.\w+$/, ".json")]) assetFail("bad path"); // 動畫拼圖檔（規格 A3）
  return change("換圖", path, snap, [{ path: path, data: content }], cleanText(data.note));
}

// ── 紀錄、換回（規格 D） ──
function logRows() {
  const sheet = tab(ASSET_LOG, ASSET_LOG_HEADER);
  const last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, ASSET_LOG_HEADER.length).getDisplayValues().map((r, i) => ({ row: i + 2, values: r }));
}

const unchangedSince = (snap, files) => files.every((f) => (snap.files[f.path] || "") === f.to);

function assetHistory() {
  const snap = snapshot();
  const rows = logRows().slice(-ASSET_HISTORY_ROWS).reverse();
  return {
    rows: rows.map((r) => ({
      row: r.row,
      time: r.values[0],
      action: r.values[1],
      path: r.values[2],
      commit: r.values[4],
      note: r.values[5],
      canRevert: unchangedSince(snap, JSON.parse(r.values[3] || "[]"))
    }))
  };
}

function assetRevert(data) {
  const row = Number(data.row);
  const found = logRows().filter((r) => r.row === row)[0];
  if (!found) assetFail("not found");
  const files = JSON.parse(found.values[3] || "[]");
  const snap = snapshot();
  if (!unchangedSince(snap, files)) assetFail("changed later");
  const changes = files.map((f) => (f.from ? { path: f.path, sha: f.from } : { path: f.path, remove: true }));
  return change("換回", found.values[2], snap, changes, "換回第 " + row + " 列（" + found.values[1] + "）");
}

// ── 相簿（規格 E） ──
function readAlbums(snap) {
  const sha = snap.files[ALBUMS_PATH];
  if (!sha) return [];
  const list = JSON.parse(blobText(sha));
  return Array.isArray(list) ? list : [];
}

const albumsChange = (albums) => ({ path: ALBUMS_PATH, data: Utilities.base64Encode(JSON.stringify(albums, null, 2) + "\n", Utilities.Charset.UTF_8) });

function findAlbum(albums, id) {
  for (let i = 0; i < albums.length; i++) if (albums[i].id === id) return i;
  return -1;
}

function albumList() {
  return { albums: readAlbums(snapshot()) };
}

const shortId = () => Utilities.getUuid().replace(/-/g, "").toLowerCase().slice(0, 8);
const goodSize = (n) => Number.isInteger(n) && n > 0 && n <= 10000;

function albumAdd(data) {
  const photos = Array.isArray(data.photos) ? data.photos : [];
  if (!photos.length) assetFail("missing");
  if (photos.length > ALBUM_MAX_PHOTOS) assetFail("too many");
  const snap = snapshot();
  const albums = readAlbums(snap);
  let album;
  if (data.albumId) {
    const at = findAlbum(albums, data.albumId);
    if (at >= 0) album = albums[at];
    else if (data.albumId === DOJO_ALBUM.id) albums.push((album = { id: DOJO_ALBUM.id, title: DOJO_ALBUM.title, date: "", photos: [] }));
    else assetFail("not found");
  } else {
    const title = cleanText(data.title);
    if (!title) assetFail("missing");
    albums.push((album = { id: "a" + shortId(), title: title, date: cleanText(data.date), photos: [] }));
  }
  const changes = [];
  photos.forEach((p) => {
    if (!goodSize(p.w) || !goodSize(p.h)) assetFail("bad image");
    const base = "assets/gallery/" + album.id + "/" + shortId();
    changes.push({ path: base + ".webp", data: imageData(p.full, "webp") }, { path: base + "-t.webp", data: imageData(p.thumb, "webp") });
    album.photos.push({ src: base + ".webp", thumb: base + "-t.webp", w: p.w, h: p.h, alt: "" });
  });
  changes.push(albumsChange(albums));
  return change("相簿加照片", "assets/gallery/" + album.id + "/", snap, changes, album.title + " " + photos.length + " 張");
}

function withAlbum(data, work) {
  if (!ALBUM_ID.test(String(data.albumId || ""))) assetFail("not found");
  const snap = snapshot();
  const albums = readAlbums(snap);
  const at = findAlbum(albums, data.albumId);
  if (at < 0) assetFail("not found");
  return work(snap, albums, at);
}

function albumEdit(data) {
  return withAlbum(data, (snap, albums, at) => {
    const title = cleanText(data.title);
    if (!title) assetFail("missing");
    albums[at].title = title;
    albums[at].date = cleanText(data.date);
    return change("相簿改名稱", ALBUMS_PATH, snap, [albumsChange(albums)], title);
  });
}

function albumMove(data) {
  return withAlbum(data, (snap, albums, at) => {
    const to = at + (Number(data.dir) < 0 ? -1 : 1);
    if (to < 0 || to >= albums.length) assetFail("invalid");
    const moved = albums.splice(at, 1)[0];
    albums.splice(to, 0, moved);
    return change("相簿調順序", ALBUMS_PATH, snap, [albumsChange(albums)], moved.title);
  });
}

function albumRemovePhoto(data) {
  return withAlbum(data, (snap, albums, at) => {
    const photos = albums[at].photos;
    let i = photos.length - 1;
    while (i >= 0 && photos[i].src !== data.src) i--;
    if (i < 0) assetFail("not found");
    const gone = photos.splice(i, 1)[0];
    const changes = [{ path: gone.src, remove: true }, { path: gone.thumb, remove: true }, albumsChange(albums)];
    return change("相簿刪照片", gone.src, snap, changes, albums[at].title);
  });
}

// ── 文字（規格 G） ──
// 跟 js/text-slots.js 的 TEXT_PAGES 一樣（test/text-admin.test.mjs 會比對）
const TEXT_FILES = ["index.html", "new-home.html", "about.html", "events.html", "gallery.html", "services.html", "services-story.html", "household.html", "lamp.html"];
const TEXTS_JS = "js/texts.js";
const TEXT_MAX = 2000;
const HTML_TEXT_KEY = /^([a-z-]+\.html)#(t\d+)$/;
const JS_TEXT_KEY = /^js#([a-z0-9.]+)$/;
const TODO_TAG = /^\s*<span class="todo-tag">待填<\/span>/;

function blobText(sha) {
  const blob = github("get", "blobs/" + sha);
  return Utilities.newBlob(Utilities.base64Decode(String(blob.content).replace(/\s/g, ""))).getDataAsString();
}

const textFileChange = (path, text) => ({ path: path, data: Utilities.base64Encode(text, Utilities.Charset.UTF_8) });

// 找 data-t="t<n>" 的那個元素；一個檔只能有一個
function textElement(html, id) {
  const marker = ' data-t="' + id + '"';
  const at = html.indexOf(marker);
  if (at < 0 || html.indexOf(marker, at + 1) >= 0) return null;
  const open = html.lastIndexOf("<", at);
  const tag = /^<([a-z0-9]+)/.exec(html.slice(open, at + 1));
  if (!tag) return null;
  const innerStart = html.indexOf(">", at) + 1;
  const close = html.indexOf("</" + tag[1] + ">", innerStart);
  if (close < 0) return null;
  return { open: open, innerStart: innerStart, close: close, tag: tag[1], openTag: html.slice(open, innerStart), inner: html.slice(innerStart, close) };
}

const isTodo = (el) => /class="[^"]*\btodo\b/.test(el.openTag);

// 網頁上看到的字：原始碼裡的換行、空白照網頁的規矩縮成一個空白；<br> 才是換行
function htmlToText(inner) {
  return inner
    .replace(TODO_TAG, "")
    .replace(/\s+/g, " ")
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .trim();
}

function textToHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").split("\n").join("<br />");
}

function headingsOf(html) {
  const out = [];
  const re = /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/g;
  let m;
  while ((m = re.exec(html))) out.push({ at: m.index, text: htmlToText(m[1]) });
  return out;
}

function headingBefore(headings, at) {
  let text = "";
  headings.forEach((h) => {
    if (h.at < at) text = h.text;
  });
  return text;
}

function parseTextsJs(src) {
  const m = /^((?:\/\/[^\n]*\n)*)export const TEXT = (\{[\s\S]*\});\n$/.exec(src);
  if (!m) assetFail("github");
  return { head: m[1], data: JSON.parse(m[2]) };
}

function htmlItems(file, html) {
  const headings = headingsOf(html);
  const items = [];
  const re = / data-t="(t\d+)"/g;
  let m;
  while ((m = re.exec(html))) {
    const el = textElement(html, m[1]);
    if (!el) continue;
    items.push({ key: file + "#" + m[1], page: file, tag: el.tag, text: htmlToText(el.inner), heading: headingBefore(headings, el.open), todo: isTodo(el) });
  }
  return items;
}

function textList() {
  const snap = snapshot();
  let items = [];
  TEXT_FILES.forEach((file) => {
    if (snap.files[file]) items = items.concat(htmlItems(file, blobText(snap.files[file])));
  });
  if (snap.files[TEXTS_JS]) {
    const data = parseTextsJs(blobText(snap.files[TEXTS_JS])).data;
    Object.keys(data).forEach((k) => items.push({ key: "js#" + k, page: TEXTS_JS, tag: "js", text: data[k], heading: "", todo: false }));
  }
  return { items: items };
}

function cleanLongText(value) {
  const text = String(value == null ? "" : value)
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "")
    .trim();
  if (!text) assetFail("missing");
  if (text.length > TEXT_MAX) assetFail("too long");
  return text;
}

function saveHtmlText(key, file, id, text) {
  const snap = snapshot();
  if (!snap.files[file]) assetFail("not found");
  const html = blobText(snap.files[file]);
  const el = textElement(html, id);
  if (!el) assetFail("not found");
  // 填了待填框：拿掉「待填」小標和 todo 這個 class，其他 class 留著（規格 G4）
  const openTag = isTodo(el)
    ? el.openTag.replace(/ class="([^"]*)"/, (all, c) => {
        const rest = c.split(/\s+/).filter((x) => x && x !== "todo");
        return rest.length ? ' class="' + rest.join(" ") + '"' : "";
      })
    : el.openTag;
  const next = html.slice(0, el.open) + openTag + textToHtml(text) + html.slice(el.close);
  return change("改字", key, snap, [textFileChange(file, next)], text.slice(0, 20));
}

function saveJsText(key, name, text) {
  const snap = snapshot();
  if (!snap.files[TEXTS_JS]) assetFail("not found");
  const parsed = parseTextsJs(blobText(snap.files[TEXTS_JS]));
  if (!Object.prototype.hasOwnProperty.call(parsed.data, name)) assetFail("not found");
  parsed.data[name] = text;
  const next = parsed.head + "export const TEXT = " + JSON.stringify(parsed.data, null, 2) + ";\n";
  return change("改字", key, snap, [textFileChange(TEXTS_JS, next)], text.slice(0, 20));
}

function textSave(data) {
  const key = String(data.key || "");
  const html = HTML_TEXT_KEY.exec(key);
  const js = JS_TEXT_KEY.exec(key);
  if (!(html && TEXT_FILES.indexOf(html[1]) >= 0) && !js) assetFail("bad path");
  const text = cleanLongText(data.text);
  return html ? saveHtmlText(key, html[1], html[2], text) : saveJsText(key, js[1], text);
}
