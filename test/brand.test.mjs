// 2026-12-05 使用者給的「116 年度光明燈 網頁視覺設計調整規範」：延續官網 tzuhuii.netlify.app 的深藍＋暖金。
// 先做信眾頁（household.html），之後全站。brand.css 是這套調性，載在 pages.css 後面。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { untag } from "./untag.mjs";

const read = (p) => untag(readFileSync(new URL(`../${p}`, import.meta.url), "utf8"));
const css = () => read("brand.css");
const rule = (sheet, selector) => {
  const text = `\n${sheet.replace(/\r\n/g, "\n")}`;
  const at = text.indexOf(`\n${selector} {`);
  if (at < 0) return "";
  const open = text.indexOf("{", at);
  return text.slice(open + 1, text.indexOf("}", open));
};
const pngSize = (p) => {
  const b = readFileSync(new URL(`../${p}`, import.meta.url));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

// 規範第二節的五個顏色
test("14a. 品牌色：深海軍藍、古典暖金、香檳金、暖米白、紙張米色", () => {
  const root = rule(css(), ":root");
  for (const [name, hex] of [["--navy", "#142c49"], ["--brand-gold", "#be9660"], ["--champagne", "#e6cb9c"], ["--ivory", "#fbf8f2"], ["--paper-beige", "#f4eee4"]]) {
    assert.match(root.toLowerCase(), new RegExp(`${name}:\\s*${hex};`), name);
  }
});

// 規範第三、九節：沿用原 LOGO、不變形
test("14b. 信眾頁頁首：官網 LOGO、116 年度光明燈、一燈長明・祈願平安", () => {
  const html = read("household.html");
  assert.match(html, /<link rel="stylesheet" href="brand.css" \/>/);
  assert.ok(html.indexOf('href="brand.css"') > html.indexOf('href="pages.css"'), "brand.css 在 pages.css 後面");
  const hero = html.match(/<div class="hero hero-brand">([\s\S]*?)<\/div>\s*<div class="content/)?.[1] ?? "";
  assert.match(hero, /<img class="brand-logo" src="assets\/brand-logo\.png" alt="慈惠道場標誌" width="229" height="360" \/>/);
  assert.match(hero, /<h1>116 年度光明燈<\/h1>/);
  assert.match(hero, /<p class="brand-sub">一燈長明・祈願平安<\/p>/);
  assert.match(hero, /class="brand-rule"/);
});

test("14c. LOGO 比例跟官網原檔一樣（2645×4157），沒有變形", () => {
  const { w, h } = pngSize("assets/brand-logo.png");
  assert.equal(Math.round((h * 2645) / 4157), w);
});

// 規範第四節：標題明體、內文黑體；功能資訊不用書法字
test("14d. 字體：標題 Noto Serif TC、內文 Noto Sans TC，不載毛筆字和楷書", () => {
  const html = read("household.html");
  assert.doesNotMatch(html, /Yuji\+Boku|LXGW/);
  const sheet = css();
  assert.match(rule(sheet, "body.brand-page"), /font-family:\s*var\(--sans\)/);
  assert.match(rule(sheet, ".brand-page h1,\n.brand-page h2,\n.brand-page h3"), /font-family:\s*var\(--serif\)/);
});

// 規範第二節：暖米白是頁面底、紙張米色是卡片；第五節：細線、圓角 8–12px、不要厚陰影
test("14e. 資料卡片：紙張米色、細邊線、圓角 8–12px、沒有厚陰影；頁面底是暖米白", () => {
  assert.match(rule(css(), "body.brand-page"), /background:\s*var\(--ivory\)/);
  const card = rule(css(), ".brand-page .hh-person,\n.brand-page .hh-pay");
  assert.match(card, /background:\s*var\(--paper-beige\)/);
  assert.match(card, /border:\s*1px solid/);
  const r = Number(card.match(/border-radius:\s*(\d+)px/)?.[1]);
  assert.ok(r >= 8 && r <= 12, `圓角 ${r}`);
  assert.doesNotMatch(css(), /box-shadow:\s*0 \d+px (?:[3-9]\d|\d{3})px/, "沒有大範圍陰影");
});

// 規範第七節：主要按鈕深藍底暖白字；次要米白底深藍字細框
test("14f. 按鈕：主要深藍底、次要米白底深藍字", () => {
  const sheet = css();
  const main = rule(sheet, ".brand-page .lamp-btn");
  assert.match(main, /background:\s*var\(--navy\)/);
  assert.match(main, /color:\s*var\(--ivory\)/);
  const quiet = rule(sheet, ".brand-page .lamp-btn-quiet");
  assert.match(quiet, /background:\s*var\(--ivory\)/);
  assert.match(quiet, /color:\s*var\(--navy\)/);
  assert.match(quiet, /border:\s*1px solid/);
});

// 規範第七節：動態輕微；看不到動畫的人（減少動態）就不動
test("14g. 動畫只有輕微淡入，減少動態時關掉", () => {
  const sheet = css();
  for (const m of sheet.matchAll(/animation:\s*[\w-]+\s+(\d+)ms/g)) assert.ok(Number(m[1]) <= 1200, m[0]);
  assert.match(sheet, /@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*animation:\s*none/);
});

// 規範第六節：付款方式用簡單線條圖示
test("14i. 付款方式前面有線條圖示（只是裝飾，報讀軟體跳過）", () => {
  const html = read("household.html");
  for (const name of ["銀行轉帳", "信用卡"]) {
    assert.match(html, new RegExp(`<h3><svg class="pay-icon" aria-hidden="true"[^>]*>[\\s\\S]*?</svg>${name}</h3>`), name);
  }
  assert.match(rule(css(), ".pay-icon"), /stroke:\s*var\(--brand-gold\)/);
  assert.match(rule(css(), ".pay-icon"), /fill:\s*none/);
});

// 使用者 2026-12-05：「信眾頁改完開始改其他頁，全部都改」。用 pages.css 的頁面都換成同一套
// services.html（故事版）是自己的深色畫面，等使用者給參考的 open source 重做，先不套（2026-12-06）
const BRAND_PAGES = ["household.html", "about.html", "events.html", "gallery.html", "lamp-admin.html"];
test("14j. 每一頁都用同一套品牌調性：brand.css、深藍頁首、明體標題＋黑體內文", () => {
  for (const f of BRAND_PAGES) {
    const html = read(f);
    assert.match(html, /<body class="brand-page">/, f);
    assert.ok(html.indexOf('href="brand.css"') > html.indexOf('href="pages.css"'), `${f}: brand.css 在 pages.css 後面`);
    assert.doesNotMatch(html, /Yuji\+Boku|LXGW/, `${f}: 不載毛筆字、楷書`);
  }
  const body = rule(css(), "body.brand-page");
  assert.match(body, /--brush:\s*var\(--serif\)/, "原本用毛筆字的標題改明體");
  assert.match(body, /--read:\s*var\(--sans\)/, "內文改黑體");
  const hero = rule(css(), ".brand-page .hero");
  assert.match(hero, /text-align:\s*center/, "對稱置中");
});

// 2026-12-05 使用者：深藍太沉重，「配色先照這個圖片走」——官網「以母娘為根」那段：
// 米白底、左上角暖金光暈、金色 LOGO、深藍標題字、金色小字和細線。深藍只留在字和主要按鈕
test("14k. 淺色調：頁首米白加金色光暈、不用深藍底；標題深藍字；頁尾、選單也是淺色", () => {
  const sheet = css();
  const root = rule(sheet, ":root").toLowerCase();
  assert.match(root, /--cream:\s*#fdf8ee;/);
  assert.match(root, /--cream-deep:\s*#f1e8d9;/);
  const hero = rule(sheet, ".brand-page .hero");
  assert.match(hero, /radial-gradient\([^;]*var\(--glow\)/, "暖金光暈");
  assert.match(hero, /var\(--cream\)/);
  assert.doesNotMatch(hero, /var\(--navy\)/, "頁首不是深藍底");
  // 使用者：「原本的背景圖也要」——道場實景照片淡淡地放回去，上面蓋米白，字還是清楚
  const img = rule(sheet, ".brand-page .hero .hero-img");
  assert.match(img, /url\("assets\/brand-temple\.jpg"\)/);
  assert.doesNotMatch(img, /display:\s*none/);
  assert.match(rule(sheet, ".brand-page .hero::after"), /radial-gradient\([^;]*var\(--glow\)/, "光暈蓋在照片上");
  assert.match(rule(sheet, ".brand-page .hero h1"), /color:\s*var\(--navy\)/);
  const footer = rule(sheet, ".brand-page footer");
  assert.match(footer, /background:\s*var\(--cream-deep\)/);
  assert.doesNotMatch(footer, /var\(--navy\)/);
  assert.doesNotMatch(rule(sheet, ".brand-page .pill"), /20, 44, 73/, "選單不是深藍玻璃");
  assert.doesNotMatch(rule(sheet, "html:has(body.brand-page)"), /var\(--navy\)/);
});

// 暖金 #BE9660 在米白上對比只有 2.6（WCAG 一般字要 4.5）：金色的字用深一點的金
test("14h. 金色的字夠清楚：對比至少 4.5", () => {
  const hex = rule(css(), ":root").match(/--gold-ink:\s*(#[0-9a-fA-F]{6})/)?.[1];
  assert.ok(hex, "--gold-ink");
  const lum = (h) => {
    const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (lum("#fbf8f2") + 0.05) / (lum(hex) + 0.05);
  assert.ok(ratio >= 4.5, `對比 ${ratio.toFixed(2)}`);
});

test("選單上現在這一頁：白天深底要配淺字（.brand-page .pill a 的灰字不能蓋過它）", () => {
  const css = read("brand.css");
  const plain = css.indexOf(".brand-page .pill a {");
  const current = css.search(/\.brand-page \.pill a\[aria-current="page"\] \{\s*color: var\(--ivory\);/);
  assert.ok(plain >= 0 && current > plain);
});
