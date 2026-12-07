// 2026-12-06 使用者：「後台管理你現在還沒給我入口」。
// 規格：
// K1. admin.html 是後台入口：連到光明燈後台（lamp-admin.html）、素材和文字後台（asset-admin.html），
//     堂慶後台（celebration-admin.html），每個入口一句話說能做什麼；還沒做好的（活動、祭改）寫「還在做」，不給連結。
// K2. 搜尋引擎不收（noindex），樣式跟內頁一樣（pages.css＋brand.css、brand-page）。
// K3. 給信眾看的頁都不放後台連結（入口網址只給管理的人）。
// K4. 各後台頁的頁首有「← 後台入口」回到 admin.html。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const hub = () => (existsSync(new URL("../admin.html", import.meta.url)) ? read("admin.html") : "");

test("K1. 入口連到光明燈、素材和文字兩個後台，還沒做的寫還在做", () => {
  const html = hub();
  const links = [...html.matchAll(/<a class="hub-card" href="([^"]+)">[\s\S]*?<h2>([^<]+)<\/h2>\s*<p>([^<]+)<\/p>/g)].map((m) => [m[1], m[2], m[3].length > 6]);
  assert.deepEqual(links, [["lamp-admin.html", "光明燈", true], ["asset-admin.html", "素材和文字", true], ["celebration-admin.html", "堂慶", true], ["jigai-admin.html", "祭改", true]]);
  const soon = [...html.matchAll(/<div class="hub-card soon"[^>]*>[\s\S]*?<h2>([^<]+)<\/h2>[\s\S]*?還在做/g)].map((m) => m[1]);
  assert.deepEqual(soon, ["活動管理"]);
  assert.doesNotMatch(html.match(/<div class="hub-card soon"[\s\S]*?<\/main>/)?.[0] ?? "", /<a /, "還沒做的不給連結");
});

test("K2. 搜尋引擎不收，樣式跟內頁一樣", () => {
  const html = hub();
  assert.match(html, /<meta name="robots" content="noindex" \/>/);
  assert.match(html, /<link rel="stylesheet" href="pages.css" \/>\s*<link rel="stylesheet" href="brand.css" \/>/);
  assert.match(html, /<body class="brand-page">/);
});

test("K3. 給信眾看的頁不放後台連結", () => {
  for (const f of ["index.html", "about.html", "events.html", "services.html", "gallery.html", "household.html", "celebration.html"]) {
    assert.doesNotMatch(read(f), /href="admin\.html"/, f); // household.html 有管理員才看得到的「← 回管理頁」連到 lamp-admin.html，那個可以
  }
});

test("K4. 各後台頁頁首有「← 後台入口」", () => {
  for (const f of ["lamp-admin.html", "asset-admin.html"]) {
    assert.match(read(f), /<a class="back-hub" href="admin.html">← 後台入口<\/a>/, f);
  }
});
