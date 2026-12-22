// 規格 docs/spec-share-icon-404.md
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { NOT_REPLACEABLE, SLOTS } from "../js/asset-slots.js";

const root = new URL("../", import.meta.url);
const read = (f) => (existsSync(new URL(f, root)) ? readFileSync(new URL(f, root), "utf8") : "");
const SITE = "https://tx-huang.github.io/cihui-website/";
const SHARED = { "index.html": "", "about.html": "about.html", "events.html": "events.html", "services.html": "services.html", "gallery.html": "gallery.html" };
const og = (html) => Object.fromEntries([...html.matchAll(/<meta property="og:([\w:]+)" content="([^"]*)" \/>/g)].map((m) => [m[1], m[2]]));
const pngSize = (f) => {
  const b = readFileSync(new URL(f, root));
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

test("F1. 每一頁都有小圖示（以後加新頁也要）", () => {
  const pages = [...readdirSync(root).filter((f) => f.endsWith(".html")), "h/index.html"];
  assert.ok(pages.includes("404.html"));
  for (const f of pages) {
    const up = f.startsWith("h/") ? "../" : "";
    assert.ok(read(f).includes(`<link rel="icon" type="image/png" sizes="32x32" href="${up}assets/icon-32.png" />`), `${f}: 分頁`);
    assert.ok(read(f).includes(`<link rel="apple-touch-icon" href="${up}assets/icon-180.png" />`), `${f}: 手機桌面`);
  }
});

test("F2. 小圖示的大小跟寫的一樣", () => {
  assert.deepEqual(pngSize("assets/icon-32.png"), [32, 32]);
  assert.deepEqual(pngSize("assets/icon-180.png"), [180, 180]);
});

test("F3. 小圖示由程式從標誌做出來，素材後台不單獨換", () => {
  for (const f of ["assets/icon-32.png", "assets/icon-180.png"]) assert.ok(NOT_REPLACEABLE.some((n) => n.match.test(f) && n.why.includes("make_favicon.py")), f);
  assert.match(read("tools/make_favicon.py"), /brand-logo\.png/);
});

test("O1、O2、O3. 五個公開頁貼到 LINE 有標題、說明、圖，跟頁面自己寫的一樣", () => {
  const slot = SLOTS.find((s) => s.label.includes("LINE"));
  for (const [f, path] of Object.entries(SHARED)) {
    const html = read(f);
    const tags = og(html);
    assert.equal(tags.type, "website", f);
    assert.equal(tags.site_name, "慈惠道場", f);
    assert.equal(tags.url, SITE + path, f);
    assert.equal(tags.title, html.match(/<title>([^<]*)<\/title>/)[1], f);
    assert.equal(tags.description, html.match(/<meta name="description" content="([^"]*)" \/>/)[1], f);
    assert.equal(tags.image, SITE + slot.path, f);
    assert.deepEqual([tags["image:width"], tags["image:height"]], [String(slot.w), String(slot.h)], f);
    assert.match(html, /<meta name="twitter:card" content="summary_large_image" \/>/, f);
  }
});

test("E1. 404 頁說找不到，有回首頁和同一條選單", () => {
  const html = read("404.html");
  assert.match(html, /<main>[\s\S]*<h1>找不到這一頁<\/h1>[\s\S]*<\/main>/);
  assert.match(html, /<main>[\s\S]*<a class="lamp-btn" href="index\.html">回首頁<\/a>[\s\S]*<\/main>/);
  const links = (page) => [...page.match(/<nav class="pill"[\s\S]*?<\/nav>/)[0].matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(links(html), links(read("about.html")));
  assert.doesNotMatch(html, /aria-current/, "404 不是選單裡的任何一頁");
});

test("E2. 打錯的網址有幾層都正常：base 寫在所有連結前面", () => {
  const html = read("404.html");
  const base = html.indexOf('<base href="/cihui-website/" />');
  assert.ok(base > 0);
  assert.ok(base < html.search(/(href|src)="(?!\/cihui-website\/")/), "base 在最前面");
  for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) assert.ok(!url.startsWith("#") && !url.startsWith("../"), url);
});

test("E3. 404 不給搜尋引擎收錄，日／夜跟其他頁一樣", () => {
  const html = read("404.html");
  assert.match(html, /<meta name="robots" content="noindex" \/>/);
  for (const f of ["js/theme-early.js", "js/theme-switch.js", "theme.css", "brand.css", "pages.css"]) assert.ok(html.includes(`"${f}"`), f);
});
