// 2026-12-06 使用者：「關於道場那頁參考 netlify 的故事去做」。
// 內容照官網 tzuhuii.netlify.app 的 seed.json（道場定位、母娘法脈、修行精神、道場誌、樞理）。
// 規格：
// S1. 「道場緣起」不再是待填：放官網的道場定位那段，下面兩塊「母娘法脈」「修行精神」。
// S2. 「慈惠道場誌」是一條直的年表，照年份排：2000 建堂啟程、2014 扎根桃園、2024 中部安座、2026 正式領法籍進入玄門。
//     全部直接看得到（官網要點年份才換，手機上要點很多下；我們四段很短，直接排開）。
// S3. 年表下面一塊「樞理 玄秋月」，寫聯繫窗口做什麼。
// S4. 頁面只有：道場緣起 → 慈惠道場誌（2026-12-06 使用者：「供奉神明以下拿掉」）。
// S5. 新的中文字都能在素材後台改（有 data-t）。
// S6. 年表的樣式在 brand.css：年份用暖金色、左邊一條細金線。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const html = read("about.html");
const section = (id) => html.match(new RegExp(`<section id="${id}"[\\s\\S]*?</section>`))?.[0] ?? ""; // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp -- id 只來自這個檔案寫死的字串
const plain = (s) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, "");

test("S1. 道場緣起放官網的道場定位、母娘法脈、修行精神", () => {
  const s = section("origin");
  assert.match(s, /<h2[^>]*>道場緣起<\/h2>/);
  assert.doesNotMatch(s, /todo/, "不再是待填");
  assert.ok(plain(s).includes("慈惠道場以無極瑤池金母為主神，重視修持、教化與責任。"));
  const points = [...s.matchAll(/<h3[^>]*>([^<]+)<\/h3>\s*<p[^>]*>([^<]+)<\/p>/g)].map((m) => [m[1], m[2].slice(0, 8)]);
  assert.deepEqual(points, [
    ["母娘法脈", "承母恩而立，循法"],
    ["修行精神", "不以喧嘩為榮，不"]
  ]);
});

test("S2. 慈惠道場誌照年份排，全部直接看得到", () => {
  const s = section("chronicle");
  assert.match(s, /<h2[^>]*>慈惠道場誌<\/h2>/);
  const items = [...s.matchAll(/<li>\s*<span class="chron-year"[^>]*>(\d{4})<\/span>\s*<h3[^>]*>([^<]+)<\/h3>\s*<p[^>]*>([^<]+)<\/p>\s*<\/li>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(items, [
    ["2000", "建堂啟程"],
    ["2014", "扎根桃園"],
    ["2024", "中部安座"],
    ["2026", "正式領法籍進入玄門"]
  ]);
  assert.match(s, /<ol class="chronicle">/);
  assert.doesNotMatch(s, /hidden|<button/, "不用點就看得到");
});

test("S3. 年表下面有樞理 玄秋月", () => {
  const s = section("chronicle");
  const m = s.match(/<div class="steward">\s*<h3[^>]*>樞理 玄秋月<\/h3>\s*<p[^>]*>([^<]+)<\/p>/);
  assert.ok(m, "steward block");
  assert.ok(m[1].includes("聯繫窗口"));
});

test("S4. 頁面只有緣起、道場誌，供奉神明以下拿掉", () => {
  const order = [...html.matchAll(/<h2[^>]*>([^<]+)<\/h2>/g)].map((m) => m[1]);
  assert.deepEqual(order, ["道場緣起", "慈惠道場誌"]);
  assert.doesNotMatch(html, /deityCards|dojoPhotos|js\/page\.js/, "神明卡片、道場照片和排它們的程式都不載");
});

test("S5. 新的字都有 data-t（素材後台能改）", () => {
  for (const id of ["origin", "chronicle"]) {
    assert.ok(section(id).length > 0, `${id} 存在`);
    for (const m of section(id).matchAll(/<(h2|h3|p)([^>]*)>/g)) { // 年份只有數字，tag_texts 只標中文字
      assert.match(m[2], /data-t="t\d+"/, `${id}: <${m[1]}${m[2]}>`);
    }
  }
});

test("S6. 年表樣式：年份暖金、左邊細金線", () => {
  const css = read("brand.css");
  assert.match(css, /\.chronicle\s*\{[^}]*border-left:\s*1px solid var\(--brand-gold\)/);
  assert.match(css, /\.chron-year\s*\{[^}]*color:\s*var\(--gold-ink\)/);
});
