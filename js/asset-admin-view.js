// 素材管理頁（asset-admin.html）的畫面。規格 docs/asset-admin.md；計算在 js/asset-image.js，送出在 js/asset-store.js。
import { SLOTS } from "./asset-slots.js";
import { coverCrop, mimeFor, hasTransparency, needsAlphaWarning, encodedProblem, galleryFull, galleryThumb, textGrowthWarning } from "./asset-image.js";
import { TEXT_LABELS, TEXT_PAGES } from "./text-slots.js";
import { createAssetStore } from "./asset-store.js";
import { DOJO_ALBUM_ID } from "./gallery.js";

const PASSWORD_KEY = "cihui-asset-admin-password"; // 跟光明燈管理頁分開記（F1）
const BATCH = 10; // 跟 tools/asset-sheet.gs 的 ALBUM_MAX_PHOTOS 一樣
const MAX_PICK = 30;
const DONE = "好了，大約 1～2 分鐘後網站會換好（有的手機要重新整理才看得到）。";
const ERRORS = {
  password: "密碼不對。",
  locked: "密碼錯太多次，10 分鐘後再試。",
  "no password": "還沒設素材密碼：請到試算表「設定」分頁的「素材密碼」那一列打一個。",
  "no token": "還沒設 GitHub 金鑰（做法在 docs/asset-admin.md「使用者要自己做的」）。",
  busy: "剛好有別人在改網站，請再按一次。",
  "changed later": "這張圖後來又改過：請先換回比較新的那次。",
  "too big": "這張圖太大，請換一張小一點的。",
  "no webp": "這個瀏覽器存不了 webp 格式，請改用電腦的 Chrome。",
  "wrong type": "這個瀏覽器存不出這種格式，請改用電腦的 Chrome。",
  "bad image": "這個檔不是圖片，或格式不對。",
  "too long": "字太多了（最多 2000 字）。",
  "not found": "找不到（可能剛被別人改了），請重新整理。",
  missing: "請先填好（不能空白）。",
  github: "GitHub 沒有回應，等一下再試。",
  network: "連不上，請檢查網路再試一次。"
};
const say = (code) => ERRORS[code] ?? `出錯了（${code}）`;

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const store = createAssetStore();
let password = "";

function session() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null; // 私密瀏覽不給存：照舊每次登入
  }
}
const remember = (pw) => {
  try {
    session()?.setItem(PASSWORD_KEY, pw);
  } catch {
    // 存不了：下次再打一次
  }
};

function status(text, bad = false) {
  const m = $("assetMsg");
  m.textContent = text;
  m.classList.toggle("bad", bad);
}

// 送出、等回答；失敗的話在畫面上說原因，回傳 null
// busyText 是 null：不動狀態列（剛做完的「好了」還要留著）
async function call(work, busyText = "送出中…") {
  if (busyText !== null) status(busyText);
  try {
    const out = await work();
    if (out.ok) return out;
    status(say(out.error), true);
  } catch {
    status(say("network"), true);
  }
  return null;
}

// ── 讀圖、畫圖 ──
const loadBitmap = (file) => createImageBitmap(file); // 手機照片的方向：瀏覽器照 EXIF 轉好
function canvasOf(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
const encode = (canvas, type) => new Promise((done) => canvas.toBlob(done, type, type === "image/png" ? undefined : 0.86));
const base64Of = (blob) =>
  new Promise((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result).split(",")[1]);
    r.onerror = fail;
    r.readAsDataURL(blob);
  });

function bitmapHasAlpha(bmp) {
  const c = canvasOf(Math.min(256, bmp.width), Math.min(256, bmp.height));
  const g = c.getContext("2d");
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return hasTransparency(g.getImageData(0, 0, c.width, c.height).data);
}

async function fitToSlot(file, slot) {
  const bmp = await loadBitmap(file);
  const c = canvasOf(slot.w, slot.h);
  const r = coverCrop(bmp.width, bmp.height, slot.w, slot.h);
  c.getContext("2d").drawImage(bmp, r.sx, r.sy, r.sw, r.sh, 0, 0, slot.w, slot.h);
  const blob = await encode(c, mimeFor(slot.path));
  return { blob, alpha: bitmapHasAlpha(bmp), problem: encodedProblem({ path: slot.path, type: blob?.type, size: blob?.size ?? 0 }) };
}

async function galleryPhoto(file) {
  const bmp = await loadBitmap(file);
  const full = galleryFull(bmp.width, bmp.height);
  const thumb = galleryThumb(full.w, full.h);
  const draw = (size) => {
    const c = canvasOf(size.w, size.h);
    c.getContext("2d").drawImage(bmp, 0, 0, size.w, size.h);
    return encode(c, "image/webp");
  };
  const [a, b] = await Promise.all([draw(full), draw(thumb)]); // 兩張各畫各的，誰先好都一樣
  if (a?.type !== "image/webp" || b?.type !== "image/webp") throw new Error("no webp");
  return { full: await base64Of(a), thumb: await base64Of(b), w: full.w, h: full.h };
}

// ── 換圖 ──
const shownUrl = (path) => store.replaced?.get(path) ?? `${path}?t=${Date.now()}`;

function slotCard(slot) {
  const card = el("div", "asset-card");
  const pic = el("img", slot.alpha ? "asset-pic checker" : "asset-pic");
  pic.src = shownUrl(slot.path);
  pic.alt = slot.label;
  pic.loading = "lazy";
  const meta = el("div", "asset-meta");
  meta.append(el("strong", "", slot.label), el("span", "small", `${slot.w}×${slot.h}${slot.alpha ? "・去背" : ""}`));
  if (slot.hint) meta.append(el("span", "small asset-hint", slot.hint));
  const pick = el("input");
  pick.type = "file";
  pick.accept = "image/*";
  pick.hidden = true;
  const btn = el("button", "lamp-btn lamp-btn-quiet", "換這張");
  btn.type = "button";
  btn.addEventListener("click", () => pick.click());
  pick.addEventListener("change", () => {
    if (pick.files[0]) prepareReplace(slot, pick.files[0], pic);
    pick.value = "";
  });
  card.append(pic, meta, btn, pick);
  return card;
}

function renderSlots() {
  const box = $("slotGroups");
  box.replaceChildren();
  const pages = [...new Set(SLOTS.map((s) => s.page))];
  for (const page of pages) {
    const group = el("div", "asset-group");
    group.append(el("h3", "", page));
    const grid = el("div", "asset-grid");
    for (const s of SLOTS.filter((x) => x.page === page)) grid.append(slotCard(s));
    group.append(grid);
    box.append(group);
  }
}

async function prepareReplace(slot, file, pic) {
  status("處理圖片中…");
  let out;
  try {
    out = await fitToSlot(file, slot);
  } catch {
    return status(say("bad image"), true);
  }
  if (out.problem) return status(say(out.problem), true);
  status("");
  const warn = needsAlphaWarning(slot, out.alpha);
  const ok = await confirmCompare(slot, out.blob, warn);
  if (!ok) return;
  const data = await base64Of(out.blob);
  if (await call(() => store.replace(password, slot.path, data, ok.note))) {
    status(DONE);
    pic.src = shownUrl(slot.path);
  }
}

// 換之前並排給看（B5）；去背位置換到不透明的圖，要再按一次（B2）
function confirmCompare(slot, blob, warn) {
  const d = $("compare");
  const url = URL.createObjectURL(blob);
  $("compareTitle").textContent = `換「${slot.label}」`;
  $("compareOld").src = shownUrl(slot.path);
  $("compareNew").src = url;
  for (const img of [$("compareOld"), $("compareNew")]) img.classList.toggle("checker", slot.alpha);
  $("compareWarn").textContent = warn ? "這張沒有透明背景，換上去會變成一個方塊。確定要換嗎？" : "";
  $("compareOk").textContent = warn ? "還是要換" : "確定換";
  $("compareNote").value = "";
  d.showModal();
  return new Promise((done) => {
    const finish = (answer) => {
      URL.revokeObjectURL(url);
      d.close();
      done(answer);
    };
    $("compareOk").onclick = () => finish({ note: $("compareNote").value.trim() });
    $("compareCancel").onclick = () => finish(null);
    d.oncancel = () => finish(null);
  });
}

// ── 相簿 ──
let albums = [];

async function loadAlbumList(keepMessage = false) {
  const out = await call(() => store.albums(password), keepMessage ? null : "讀相簿中…");
  if (!out) return;
  if (!keepMessage) status("");
  albums = out.albums;
  renderAlbums();
}

async function uploadPhotos(files, target) {
  const list = [...files].slice(0, MAX_PICK);
  if (files.length > MAX_PICK) status(`一次最多 ${MAX_PICK} 張，先送前 ${MAX_PICK} 張。`);
  let albumId = target.albumId;
  for (let i = 0; i < list.length; i += BATCH) {
    status(`處理照片 ${i + 1}～${Math.min(i + BATCH, list.length)} / ${list.length}…`);
    let photos;
    try {
      photos = await Promise.all(list.slice(i, i + BATCH).map(galleryPhoto)); // 各張獨立，送出時照選的順序
    } catch (err) {
      return status(say(err?.message === "no webp" ? "no webp" : "bad image"), true);
    }
    const out = await call(() => store.albumAdd(password, { albumId, title: target.title, date: target.date, photos }), `上傳 ${i + photos.length} / ${list.length}…`);
    if (!out) return;
    if (!albumId) albumId = await newestAlbumId(target.title);
  }
  status(DONE);
  await loadAlbumList(true);
}

// 剛開的相簿：下一批要加到同一本
async function newestAlbumId(title) {
  const out = await store.albums(password);
  const found = (out.albums ?? []).filter((a) => a.title === title).pop();
  return found?.id;
}

function albumButton(text, onClick) {
  const b = el("button", "lamp-btn lamp-btn-quiet hh-small-btn", text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

function filePicker(label, onFiles) {
  const wrap = el("label", "lamp-btn hh-small-btn", label);
  const input = el("input");
  input.type = "file";
  input.accept = "image/*";
  input.multiple = true;
  input.hidden = true;
  input.addEventListener("change", () => {
    if (input.files.length) onFiles(input.files);
    input.value = "";
  });
  wrap.append(input);
  return wrap;
}

function albumHead(album, index) {
  const head = el("div", "asset-album-head");
  const title = el("input", "lamp-input");
  title.value = album.title;
  title.maxLength = 40;
  title.setAttribute("aria-label", "相簿名稱");
  const date = el("input", "lamp-input");
  date.value = album.date ?? "";
  date.maxLength = 40;
  date.placeholder = "日期";
  date.setAttribute("aria-label", "日期");
  const save = albumButton("存名稱", async () => {
    if (await call(() => store.albumEdit(password, album.id, title.value.trim(), date.value.trim()))) {
      status(DONE);
      loadAlbumList(true);
    }
  });
  const move = (dir) => async () => {
    if (await call(() => store.albumMove(password, album.id, dir))) {
      status(DONE);
      loadAlbumList(true);
    }
  };
  head.append(title, date, save);
  if (index > 0) head.append(albumButton("往前", move(-1)));
  if (index < albums.length - 1) head.append(albumButton("往後", move(1)));
  head.append(filePicker("加照片", (files) => uploadPhotos(files, { albumId: album.id })));
  return head;
}

function photoTile(album, p) {
  const tile = el("figure", "asset-photo");
  const img = el("img");
  img.src = p.thumb;
  img.alt = p.alt || album.title;
  img.loading = "lazy";
  const del = albumButton("刪", async () => {
    if (!confirm("刪掉這張照片？（刪錯了可以到「紀錄」換回）")) return;
    if (await call(() => store.albumRemovePhoto(password, album.id, p.src))) {
      status(DONE);
      loadAlbumList(true);
    }
  });
  tile.append(img, del);
  return tile;
}

function renderAlbums() {
  const box = $("albumList");
  box.replaceChildren();
  if (!albums.some((a) => a.id === DOJO_ALBUM_ID)) {
    const dojo = el("div", "asset-album");
    dojo.append(el("h3", "", "道場照片"), el("p", "small", "還沒有照片。這本放道場外觀、正殿的照片，會出現在相簿頁。"));
    dojo.append(filePicker("加照片", (files) => uploadPhotos(files, { albumId: DOJO_ALBUM_ID })));
    box.append(dojo);
  }
  albums.forEach((album, i) => {
    const card = el("div", "asset-album");
    card.append(albumHead(album, i));
    const grid = el("div", "asset-photos");
    for (const p of album.photos) grid.append(photoTile(album, p));
    if (!album.photos.length) grid.append(el("p", "small", "這本沒有照片（相簿頁不會顯示）。"));
    card.append(grid);
    box.append(card);
  });
}

function startNewAlbum(files) {
  const title = $("newAlbumTitle").value.trim();
  if (!title) return status(say("missing"), true);
  uploadPhotos(files, { title, date: $("newAlbumDate").value.trim() }).then(() => {
    $("newAlbumTitle").value = "";
    $("newAlbumDate").value = "";
  });
}

// ── 紀錄 ──
async function loadHistory(keepMessage = false) {
  const out = await call(() => store.history(password), keepMessage ? null : "讀紀錄中…");
  if (!out) return;
  if (!keepMessage) status("");
  const body = $("historyTable").querySelector("tbody");
  body.replaceChildren();
  for (const r of out.rows) {
    const tr = el("tr");
    const label = SLOTS.find((s) => s.path === r.path)?.label ?? r.path;
    for (const text of [r.time, r.action, label, r.note]) tr.append(el("td", "", text));
    const td = el("td");
    const btn = albumButton("換回", async () => {
      if (!confirm(`把第 ${r.row} 列（${r.action}）換回改之前？`)) return;
      if (await call(() => store.revert(password, r.row))) {
        status(DONE);
        loadHistory(true);
      }
    });
    btn.disabled = !r.canRevert;
    if (!r.canRevert) btn.title = say("changed later");
    td.append(btn);
    tr.append(td);
    body.append(tr);
  }
}

// ── 文字（規格 G） ──
const TAG_NAMES = { h1: "大標題", h2: "標題", h3: "小標題", p: "段落", a: "連結", button: "按鈕", li: "清單", label: "選項", span: "字", summary: "摺疊標題", figcaption: "圖說", strong: "粗體字", small: "小字" };
let textItems = [];

function textPlace(item) {
  if (item.tag === "js") return TEXT_LABELS[item.key.slice(3)] ?? ["其他", item.key];
  const page = TEXT_PAGES.find((p) => p.file === item.page)?.name ?? item.page;
  const kind = item.todo ? "待填" : (TAG_NAMES[item.tag] ?? "字");
  return [page, item.heading ? `${item.heading}・${kind}` : kind];
}

function textRow(item) {
  const [, where] = textPlace(item);
  const row = el("div", item.todo ? "asset-text todo-row" : "asset-text");
  const box = el("textarea", "lamp-input");
  box.value = item.text;
  box.rows = Math.min(8, Math.max(1, Math.ceil(item.text.length / 40) + (item.text.match(/\n/g)?.length ?? 0)));
  box.setAttribute("aria-label", where);
  const save = albumButton("存", () => saveText(item, box, save));
  save.disabled = true;
  box.addEventListener("input", () => (save.disabled = box.value.trim() === item.text || !box.value.trim()));
  row.append(el("span", "small asset-text-where", where), box, save);
  return row;
}

async function saveText(item, box, btn) {
  const text = box.value.trim();
  if (textGrowthWarning(item.text, text) && !confirm("字變多很多，版面可能會擠。還是要存嗎？（存好後去網站看一下）")) return;
  btn.disabled = true;
  if (await call(() => store.textSave(password, item.key, text))) {
    item.text = text;
    item.todo = false;
    status(DONE);
  } else {
    btn.disabled = false;
  }
}

function renderTexts() {
  const words = $("textSearch").value.trim();
  const shown = words ? textItems.filter((i) => i.text.includes(words) || textPlace(i).join(" ").includes(words)) : textItems;
  $("textCount").textContent = words ? `找到 ${shown.length} 段` : `共 ${textItems.length} 段`;
  const box = $("textGroups");
  box.replaceChildren();
  const groups = new Map();
  for (const item of shown) {
    const [page] = textPlace(item);
    if (!groups.has(page)) groups.set(page, []);
    groups.get(page).push(item);
  }
  for (const [page, items] of groups) {
    const group = el("details", "asset-group");
    group.open = Boolean(words) || groups.size === 1;
    group.append(el("summary", "", `${page}（${items.length}）`));
    for (const item of items) group.append(textRow(item));
    box.append(group);
  }
}

async function loadTexts() {
  const out = await call(() => store.textList(password), "讀網頁上的字中…（大約 5～10 秒）");
  if (!out) return;
  status("");
  textItems = out.items;
  renderTexts();
}

// ── 分頁、登入 ──
const LOADERS = { slots: renderSlots, albums: loadAlbumList, texts: loadTexts, history: loadHistory };
function showTab(name) {
  for (const t of document.querySelectorAll(".asset-tab")) t.setAttribute("aria-selected", String(t.dataset.tab === name));
  for (const key of Object.keys(LOADERS)) $(`panel-${key}`).hidden = key !== name;
  LOADERS[name]();
}

async function login(pw) {
  $("loginMsg").textContent = "確認中…";
  let out;
  try {
    out = await store.login(pw);
  } catch {
    out = { ok: false, error: "network" };
  }
  if (!out.ok) {
    $("loginMsg").textContent = say(out.error);
    return;
  }
  password = pw;
  remember(pw);
  $("loginMsg").textContent = "已登入。";
  $("assetLogout").hidden = false;
  $("assetTools").hidden = false;
  showTab("slots");
}

function start() {
  $("assetDemo").hidden = !store.demo;
  $("assetLogin").addEventListener("click", () => login($("assetPassword").value));
  $("assetPassword").addEventListener("keydown", (e) => e.key === "Enter" && login($("assetPassword").value));
  $("assetLogout").addEventListener("click", () => {
    try {
      session()?.removeItem(PASSWORD_KEY);
    } catch {
      // 本來就沒存
    }
    location.reload();
  });
  for (const t of document.querySelectorAll(".asset-tab")) t.addEventListener("click", () => showTab(t.dataset.tab));
  $("historyRefresh").addEventListener("click", () => loadHistory());
  let searchTimer = 0;
  $("textSearch").addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(renderTexts, 200); // 打字打完再找，不要每打一個字就重排
  });
  $("newAlbumFiles").addEventListener("change", (e) => {
    if (e.target.files.length) startNewAlbum(e.target.files);
    e.target.value = "";
  });
  let saved = "";
  try {
    saved = session()?.getItem(PASSWORD_KEY) ?? "";
  } catch {
    saved = "";
  }
  if (saved) login(saved);
}

start();
