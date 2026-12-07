// 內頁（關於道場、法會活動、服務、相簿）的規格：
// 1. 每一頁上方都有同一條選單：慈惠道場（回首頁）、關於道場、法會活動、服務、相簿；現在在哪一頁要標出來
// 2. 法會日期寫在 js/events.js，一行一場（以後改這個檔就好）；頁面照農曆月日排好，
//    日期寫成「農曆七月十八」；還沒跟道場確認的標「待確認」
// 3. 道場還沒給的內容一律放進「待填」框，不會看起來像真的資料
// 4. 動畫：只有頁首的字進場時浮上來一次（細節在 polish.test.mjs）
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { untag } from "./untag.mjs";
import { lunarDate, eventRows, EVENTS } from "../js/events.js";

const PAGES = { "about.html": "關於道場", "events.html": "法會活動", "services.html": "服務", "gallery.html": "相簿" };
const read = (f) => untag(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));

test("every inner page has the same menu, and marks the page you are on", () => {
  for (const [file, label] of Object.entries(PAGES)) {
    const html = read(file);
    assert.match(html, /<html lang="zh-Hant">/, `${file}: language`);
    assert.match(html, /name="viewport"/, `${file}: phone-friendly`);
    assert.match(html, /<link rel="stylesheet" href="pages.css"/, `${file}: shared style`);
    assert.match(html, new RegExp(`<title>${label} — 慈惠道場</title>`), `${file}: title`);
    const nav = html.match(/<nav class="pill"[\s\S]*?<\/nav>/)?.[0] ?? "";
    assert.match(nav, /<a class="brand" href="index.html"><img src="assets\/brand-logo.png" alt="" width="17" height="26" \/>慈惠道場<\/a>/, `${file}: back to the home page`);
    for (const [f, l] of Object.entries(PAGES)) {
      const current = f === file ? ' aria-current="page"' : "";
      assert.ok(nav.includes(`<a href="${f}"${current}>${l}</a>`), `${file}: link to ${l}${current ? " (marked current)" : ""}`);
    }
    assert.equal((nav.match(/aria-current/g) || []).length, 1, `${file}: only one page marked`);
    if (file !== "about.html") assert.match(html, /<script type="module" src="js\/(page|story-view).js"><\/script>/, `${file}: page script`); // services.html 是故事版，用自己的 story-view.js；about.html 2026-12-06 起只有字，不用程式
  }
});

test("lunar dates are written the traditional way", () => {
  assert.equal(lunarDate(1, 1), "農曆正月初一");
  assert.equal(lunarDate(2, 2), "農曆二月初二");
  assert.equal(lunarDate(2, 15), "農曆二月十五");
  assert.equal(lunarDate(7, 18), "農曆七月十八");
  assert.equal(lunarDate(9, 9), "農曆九月初九");
  assert.equal(lunarDate(5, 10), "農曆五月初十");
  assert.equal(lunarDate(3, 20), "農曆三月二十");
  assert.equal(lunarDate(5, 23), "農曆五月廿三");
  assert.equal(lunarDate(12, 30), "農曆十二月三十");
  assert.equal(lunarDate(11, 11), "農曆十一月十一");
});

test("events come from one list, sorted through the lunar year; unconfirmed ones say so", () => {
  const rows = eventRows([
    { name: "乙", month: 9, day: 9, confirmed: true },
    { name: "甲", month: 2, day: 15, confirmed: false },
    { name: "丙", month: 2, day: 2, confirmed: true, note: "頭牙" }
  ]);
  assert.deepEqual(
    rows.map((r) => [r.date, r.name, r.pending]),
    [
      ["農曆二月初二", "丙", false],
      ["農曆二月十五", "甲", true],
      ["農曆九月初九", "乙", false]
    ]
  );
  assert.equal(rows[0].note, "頭牙");
  assert.equal(rows[1].note, "");
});

test("the four deities' birthdays are on the list, all still waiting for the temple to confirm", () => {
  const names = EVENTS.map((e) => e.name).join("、");
  for (const d of ["瑤池金母", "九天玄女", "中壇元帥", "福德正神"]) assert.ok(names.includes(d), d);
  assert.ok(EVENTS.every((e) => e.confirmed === false), "nothing is marked confirmed until the temple says so");
});

test("anything the temple has not given yet sits in a clearly marked 待填 box", () => {
  for (const file of Object.keys(PAGES)) {
    const html = read(file);
    const boxes = html.match(/<div class="(?:[^"]* )?todo\b[^"]*"[^>]*>[\s\S]*?<\/div>/g) || [];
    // about.html 2026-12-06 照官網填好了；gallery.html 2026-12-07 改成空白卡片圓環（docs/spec-gallery-showcase.md S13）
    if (!["about.html", "gallery.html"].includes(file)) assert.ok(boxes.length >= 1, `${file}: has 待填 boxes`);
    for (const b of boxes) assert.match(b, /待填/, `${file}: every box says 待填`);
  }
  const css = read("pages.css");
  assert.match(css, /\.todo\s*\{[^}]*dashed/, "待填 boxes have a dashed border");
});

test("printing: the menu is left out", () => {
  const css = read("pages.css");
  assert.match(css.slice(css.indexOf("@media print")), /\.topbar\s*\{[^}]*display:\s*none/);
});

// 6. 重要的字要讀得清楚：跟底色的對比至少 4.5（WCAG AA）；金色只拿來畫線，字用深一點的金
test("important text is easy to read (contrast at least 4.5 against the paper)", () => {
  const css = read("pages.css");
  // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp -- 測試裡寫死的顏色變數名稱，不是外面來的字
  const v = (name) => { const at = css.indexOf(`--${name}:`); return at < 0 ? undefined : css.slice(at).match(/^[^:]*:\s*(#[0-9a-f]{6})/i)?.[1]; };
  const lum = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  for (const name of ["text", "text-soft", "gold-text"]) {
    const c = v(name);
    assert.ok(c, `--${name} is a solid colour`);
    assert.ok(ratio(c, v("paper")) >= 4.5, `--${name} contrast ${ratio(c, v("paper")).toFixed(2)}`);
  }
  assert.doesNotMatch(css, /color:\s*var\(--gold\)/, "the light gold is never used for text");
});

test("the page title is inside the main content (screen readers jumping to main still hear it)", () => {
  for (const file of Object.keys(PAGES)) assert.match(read(file), /<main[\s>][\s\S]*<h1[\s>][\s\S]*<\/main>/, file);
});

test("a typo in a festival date is caught instead of printing a wrong date", () => {
  for (const [m, d] of [[0, 1], [13, 1], [1, 0], [1, 31], [1.5, 2]]) {
    assert.throws(() => lunarDate(m, d), RangeError, `${m}/${d}`);
  }
});

// 7. 首頁的選單跟內頁一樣：慈惠道場、關於道場、法會活動、服務、相簿（首頁另外保留風鈴開關）；
//    手機上也看得到這三個連結
// 首頁的選單、匾額字型：2026-12-06 首頁重做，改在 test/home.test.mjs H1、H9

// 2026-11-29 使用者：光明燈的頁「有點偏在左邊」。原因：服務頁的光明燈圖也叫 .lamp，它的 margin 蓋掉了 .content 的置中
test("跟 .content 放在一起的 class，自己的規則不能改 margin（不然整頁就不置中）", () => {
  const css = readFileSync(new URL("../pages.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const pages = ["about", "events", "gallery", "household", "lamp-admin", "services"];
  const extra = new Set();
  for (const p of pages) {
    const html = untag(readFileSync(new URL(`../${p}.html`, import.meta.url), "utf8"));
    for (const m of html.matchAll(/class="content ([^"]+)"/g)) m[1].split(/\s+/).forEach((c) => extra.add(c));
  }
  assert.ok(extra.has("lamp"), "光明燈的頁用 content lamp");
  for (const [, selector, body] of css.matchAll(/(?:^|\})\s*([^{}]+?)\s*\{([^}]*)\}/g)) {
    for (const one of selector.split(",").map((s) => s.trim())) {
      const bare = /^\.([\w-]+)$/.exec(one);
      if (bare && extra.has(bare[1])) assert.doesNotMatch(body, /(^|[;\s])margin(-left|-right)?\s*:/, `${one} 改了 margin`);
    }
  }
});
