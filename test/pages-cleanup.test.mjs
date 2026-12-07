// 2026-12-06 使用者篩頁面：services-story.html（故事版）取代現在的服務頁；
// 舊的個人光明燈登記（lamp.html、lamp-link.html）、新首頁草稿（new-home.html）刪掉。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const exists = (p) => existsSync(new URL(p, root));
const GONE = ["lamp.html", "lamp-link.html", "new-home.html", "new-home.css", "services-story.html", "js/lamp-view.js", "js/lamp-link-view.js", "js/opening-view.js", "js/blueprint-view.js"];

test("15a. 不要的頁和只給它們用的程式都刪掉了", () => {
  for (const f of GONE) assert.ok(!exists(f), `${f} 還在`);
});

test("15b. 服務頁就是故事版：services.html 載 story.css 和故事的程式，選單「服務」指到自己", () => {
  const html = read("services.html");
  assert.match(html, /<link rel="stylesheet" href="story.css" \/>/);
  assert.match(html, /<script type="module" src="js\/story-view.js"><\/script>/);
  assert.match(html, /<a href="services.html" aria-current="page"[^>]*>服務<\/a>/);
});

test("15c. 沒有任何頁面、程式、後台清單還連到刪掉的頁", () => {
  const files = [
    ...readdirSync(root).filter((f) => f.endsWith(".html")),
    ...readdirSync(new URL("js/", root)).filter((f) => f.endsWith(".js")).map((f) => `js/${f}`),
    "tools/asset-sheet.gs"
  ];
  for (const f of files) {
    const text = read(f);
    for (const gone of ["lamp.html", "lamp-link.html", "new-home.html", "services-story.html"]) {
      assert.ok(!text.includes(gone), `${f} 還提到 ${gone}`);
    }
  }
});
