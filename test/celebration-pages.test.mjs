// 堂慶的兩個畫面（規格 docs/spec-tangqing.md T1–T14）：信眾頁 celebration.html、樞理頁 celebration-admin.html。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { untag } from "./untag.mjs";

const read = (p) => (existsSync(new URL(`../${p}`, import.meta.url)) ? readFileSync(new URL(`../${p}`, import.meta.url), "utf8") : "");
const page = () => untag(read("celebration.html"));
const tagOf = (html, id) => html.match(new RegExp(`<[a-z]+[^>]*\\bid="${id}"[^>]*>`))?.[0] ?? ""; // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp -- id 只來自這個檔案寫死的字串
const block = (html, id) => {
  const start = html.indexOf(`id="${id}"`);
  if (start < 0) return "";
  const open = html.lastIndexOf("<", start);
  const tag = /^<([a-z]+)/.exec(html.slice(open))[1];
  let depth = 0;
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "g"); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp -- tag 是上面讀到的 HTML 標籤名（只有英文字母）
  re.lastIndex = open;
  for (let m; (m = re.exec(html)); ) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(open, re.lastIndex);
  }
  return "";
};

test("P1. 信眾頁：不給搜尋引擎收、跟光明燈頁一樣的樣式、載入畫面程式和後台入口", () => {
  const html = read("celebration.html");
  assert.match(html, /<meta name="robots" content="noindex" \/>/);
  assert.match(html, /<link rel="stylesheet" href="pages.css" \/>\s*<link rel="stylesheet" href="brand.css" \/>/);
  assert.match(html, /<body class="brand-page">/);
  assert.match(html, /<script type="module" src="js\/celebration-view\.js"><\/script>/);
  assert.match(html, /<script type="module" src="js\/admin-door\.js"><\/script>/);
  assert.match(html, /<meta property="og:title" content="堂慶敬邀" \/>/, "LINE 貼連結的標題");
});

test("P2. 兩個選擇一樣大、並排：敬邀出席、不克前來（T2）", () => {
  const html = page();
  const come = tagOf(html, "comeBtn");
  const away = tagOf(html, "awayBtn");
  assert.match(come, /class="lamp-btn cel-choice-btn"/);
  assert.match(away, /class="lamp-btn cel-choice-btn"/);
  assert.match(html, /<div class="cel-choice">\s*<button[^>]*id="comeBtn"[^>]*>敬邀出席<\/button>\s*<button[^>]*id="awayBtn"[^>]*>不克前來<\/button>\s*<\/div>/);
  assert.match(read("brand.css"), /\.cel-choice\s*\{[^}]*grid-template-columns:\s*1fr 1fr/, "並排、一樣寬");
});

test("P3. 隨喜那段一開始藏著；兩個按鈕一樣大；文字照規格第 4 節（T4）", () => {
  const html = page();
  assert.match(tagOf(html, "awayBox"), /\bhidden\b/);
  assert.match(tagOf(html, "giftBox"), /\bhidden\b/);
  const away = block(html, "awayBox");
  const text = away.replace(/<[^>]+>/g, "").replace(/\s+/g, "");
  assert.ok(text.includes("感謝您撥冗回覆。此次未能相聚，我們同樣珍惜這份心意。"), text);
  assert.ok(text.includes("若您心中有祝福想表達，歡迎隨喜贊助堂慶；不隨喜也完全無妨，母娘必定明白您的心意。"), text);
  assert.match(away, /<div class="cel-choice">\s*<button[^>]*class="lamp-btn cel-choice-btn"[^>]*id="noGiftBtn"[^>]*>這次就先不用<\/button>\s*<button[^>]*class="lamp-btn cel-choice-btn"[^>]*id="giftBtn"[^>]*>我想隨喜心意<\/button>/);
  assert.doesNotMatch(away, /\d{3,}\s*元|NT\$/, "不給建議金額");
});

test("P4. 隨喜：自己填金額、轉帳帳號可以一鍵複製、填末五碼（T4）", () => {
  const gift = block(page(), "giftBox");
  for (const id of ["amount", "bankName", "copyAccount", "bankHolder", "last5", "giftSend"]) assert.ok(gift.includes(`id="${id}"`), id);
  assert.match(tagOf(gift, "amount"), /inputmode="numeric"/);
  assert.match(tagOf(gift, "last5"), /maxlength="5"/);
});

test("P5. 回覆後：感謝的話、目前的回覆、可以改；過了截止日寫要聯絡樞理（T5、T6）", () => {
  const done = block(page(), "doneStep");
  for (const id of ["doneText", "currentReply", "changeBtn", "closedNote"]) assert.ok(done.includes(`id="${id}"`), id);
  assert.ok(done.replace(/<[^>]+>/g, "").includes("已過回覆截止日，如需更改請聯絡樞理。"));
});

test("P6. 畫面程式不用 innerHTML（信眾、樞理打的字不會變成網頁程式）", () => {
  for (const f of ["js/celebration-view.js", "js/celebration-admin-view.js"]) {
    const js = read(f);
    assert.ok(js.length > 500, `${f} 存在`);
    assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|outerHTML/, f);
  }
});

test("P7. 樞理頁：不給搜尋引擎收、回後台入口、登入、場次、替所有戶做邀請、名單（T9–T14）", () => {
  const html = read("celebration-admin.html");
  assert.match(html, /<meta name="robots" content="noindex" \/>/);
  assert.match(html, /<a class="back-hub" href="admin.html">← 後台入口<\/a>/);
  for (const id of ["adminPassword", "adminLogin", "eventSelect", "eventName", "eventWhen", "eventPlace", "eventDeadline", "eventMessage", "saveEvent", "inviteAll", "replyFilter", "totals", "inviteTable"]) {
    assert.ok(html.includes(`id="${id}"`), id);
  }
  assert.match(tagOf(html, "eventDeadline"), /type="date"/);
  const head = html.match(/<thead>[\s\S]*?<\/thead>/)?.[0] ?? "";
  assert.deepEqual([...head.matchAll(/<th>([^<]+)<\/th>/g)].map((m) => m[1]), ["戶號", "戶名", "回覆", "隨喜", "末五碼", "連結", "對帳"]);
  assert.match(html, /<script type="module" src="js\/celebration-admin-view\.js"><\/script>/);
});

test("P11. 樞理頁的地圖：下拉選台中道場、桃園道場、自己貼（照這個順序）；貼連結的格子一開始藏著；信眾頁用存的地圖（T21–T23）", () => {
  const html = read("celebration-admin.html");
  const select = block(html, "eventMap");
  assert.deepEqual([...select.matchAll(/<option value="([a-z]+)">([^<]+)<\/option>/g)].map((m) => [m[1], m[2]]), [
    ["taichung", "台中道場"],
    ["taoyuan", "桃園道場"],
    ["custom", "自己貼 Google 地圖連結"]
  ]);
  assert.match(tagOf(html, "eventMapCustom"), /\bhidden\b/);
  assert.ok(block(html, "eventMapCustom").includes('id="eventMapUrl"'));
  assert.match(tagOf(html, "eventMapUrl"), /type="url"/);
  const admin = read("js/celebration-admin-view.js");
  assert.match(admin, /mapChoice\(/, "打開舊的一場：認得是哪個選擇");
  assert.match(admin, /mapUrlFor\(/, "存的時候：選擇換成連結");
  assert.match(read("js/celebration-view.js"), /\$\("mapLink"\)\.href = eventMapLink\(event\)/);
});

test("P8. 後台入口的「堂慶」卡片連到樞理頁（不再寫還在做）", () => {
  const hub = read("admin.html");
  assert.match(hub, /<a class="hub-card" href="celebration-admin.html">\s*<h2>堂慶<\/h2>/);
  assert.doesNotMatch(hub, /<div class="hub-card soon"[^>]*>\s*<h2>堂慶<\/h2>/);
});

test("P9. 信眾頁的字可以在素材後台改：三個清單都有 celebration.html", () => {
  assert.match(read("tools/tag_texts.py"), /PAGES = \[[^\]]*"celebration\.html"/);
  assert.match(read("js/text-slots.js"), /\{ file: "celebration\.html", name: "堂慶邀請" \}/);
  assert.match(read("tools/asset-sheet.gs"), /const TEXT_FILES = \[[^\]]*"celebration\.html"/);
});

test("P10. 同一個分頁換到別戶的連結（只有 # 後面不同，瀏覽器不會重新載入）：要重新讀，不能還用上一戶的", () => {
  assert.match(read("js/celebration-view.js"), /addEventListener\("hashchange", \(\) => location\.reload\(\)\)/);
});