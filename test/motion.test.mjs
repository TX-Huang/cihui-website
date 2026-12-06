// 內頁動畫 A「金線和浮現」：規格 docs/spec-motion-a.md M1–M9。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { staggerDelay, chronicleProgress, REVEAL_TARGETS } from "../js/motion.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const css = () => read("brand.css");
const motionBlock = () => {
  const s = css();
  const start = s.indexOf("/* <motion-a>");
  const end = s.indexOf("/* </motion-a> */");
  assert.ok(start >= 0 && end > start, "brand.css 有 <motion-a> 那一段");
  return s.slice(start, end);
};
const ms = (v) => (v.endsWith("ms") ? Number(v.slice(0, -2)) : Number(v.slice(0, -1)) * 1000);

test("M1. 關於道場、法會活動、相簿載入 js/motion.js；首頁、服務頁不載", () => {
  for (const f of ["about.html", "events.html", "gallery.html"]) assert.match(read(f), /<script type="module" src="js\/motion\.js"><\/script>/, f);
  for (const f of ["index.html", "services.html"]) assert.doesNotMatch(read(f), /js\/motion\.js/, f);
});

test("M2. 先藏起來只發生在 html.motion 底下（程式沒跑，內容照常看得到）", () => {
  const block = motionBlock();
  const hiding = [...block.matchAll(/([^{}]+)\{[^}]*opacity:\s*0[;\s]/g)].map((m) => m[1].trim());
  assert.ok(hiding.length > 0);
  for (const sel of hiding) for (const one of sel.split(",")) assert.match(one.trim(), /^(html)?\.motion\b|^@keyframes|^from$|^0%$/, `「${one.trim()}」會在沒有程式時把東西藏起來`);
  assert.match(read("js/motion.js"), /classList\.add\("motion"\)/);
});

test("M3. 浮現：16px、1.1 秒；兄弟依序晚 0.12 秒，最多晚到第 4 個", () => {
  const block = motionBlock();
  assert.match(block, /translateY\(16px\)/);
  assert.match(block, /--reveal-time:\s*1100ms/);
  assert.deepEqual([0, 1, 2, 3, 4, 9].map(staggerDelay), [0, 120, 240, 360, 360, 360]);
  for (const sel of [".content > section", ".chronicle li", ".origin-points > div"]) assert.ok(REVEAL_TARGETS.includes(sel), sel);
  assert.match(read("js/motion.js"), /unobserve/, "只播一次");
});

test("M4. 段落標題的金線：浮現之後從左往右畫（0.9 秒）", () => {
  const block = motionBlock();
  assert.match(block, /\.motion \.reveal h2::before\s*\{[^}]*transform:\s*scaleX\(0\)[^}]*transform-origin:\s*left/);
  assert.match(block, /\.motion \.reveal\.shown h2::before\s*\{[^}]*transform:\s*none/);
  assert.match(block, /h2::before\s*\{[^}]*transition:\s*transform 900ms/);
});

test("M5. 頁首金線從菱形往兩邊長（1.2 秒）", () => {
  const block = motionBlock();
  assert.match(block, /\.brand-rule::before\s*\{[^}]*transform-origin:\s*right/);
  assert.match(block, /\.brand-rule::after\s*\{[^}]*transform-origin:\s*left/);
  assert.match(block, /animation:\s*rule-grow 1200ms/);
});

test("M6. 道場誌時間線跟著捲動畫：畫到的長度＝捲到的位置", () => {
  // 列表頂端在畫面 70% 那條線以下：還沒畫；整個列表都過了那條線：畫滿；中間照比例
  assert.equal(chronicleProgress({ top: 800, height: 1000 }, 1000), 0);
  assert.equal(chronicleProgress({ top: 700, height: 1000 }, 1000), 0);
  assert.equal(chronicleProgress({ top: 200, height: 1000 }, 1000), 0.5);
  assert.equal(chronicleProgress({ top: -300, height: 1000 }, 1000), 1);
  assert.equal(chronicleProgress({ top: -5000, height: 1000 }, 1000), 1);
  assert.equal(chronicleProgress({ top: 100, height: 0 }, 1000), 1, "空的列表不會除以 0");
  const block = motionBlock();
  assert.match(block, /scaleY\(var\(--drawn/);
  assert.match(block, /transition:\s*transform 600ms/);
  assert.match(block, /\.chronicle li\.lit::before\s*\{[^}]*background:\s*var\(--brand-gold\)/);
});

test("M7. 按鈕金光：只在有滑鼠的裝置、按得下去的按鈕", () => {
  const block = motionBlock();
  const hover = block.match(/@media \(hover: hover\)[^{]*\{[\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(hover, /\.lamp-btn::after/);
  assert.match(hover, /\.lamp-btn:not\(:disabled\):hover::after\s*\{[^}]*transition:\s*transform 1200ms/);
});

test("M8. 內頁之間換頁淡入淡出 0.6 秒，選單列不閃", () => {
  const block = motionBlock();
  assert.match(block, /@view-transition\s*\{\s*navigation:\s*auto;?\s*\}/);
  assert.match(block, /::view-transition-old\(root\),\s*::view-transition-new\(root\)\s*\{[^}]*animation-duration:\s*600ms/);
  assert.match(block, /\.brand-page \.topbar\s*\{[^}]*view-transition-name:\s*topbar/);
});

test("M9. 減少動態效果：全部不播", () => {
  const block = motionBlock();
  const reduce = block.match(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(reduce, /@view-transition\s*\{\s*navigation:\s*none/);
  assert.match(reduce, /\.brand-rule::before,\s*\.brand-rule::after,\s*\.brand-rule span\s*\{[^}]*animation:\s*none/);
  assert.match(read("js/motion.js"), /prefers-reduced-motion: reduce/, "有開就不加 motion，內容直接顯示");
  assert.match(block, /@media \(hover: hover\) and \(prefers-reduced-motion: no-preference\)/, "按鈕金光也不播");
});

test("M10. 只動 transform 和 opacity（不動版面）；時間都在 0.6 秒以上（慢、順）", () => {
  const block = motionBlock();
  for (const m of block.matchAll(/transition:\s*([^;]+);/g)) {
    for (const part of m[1].split(/,(?![^(]*\))/)) {
      const [prop, time] = part.trim().split(/\s+/);
      assert.ok(["transform", "opacity", "background-color", "box-shadow"].includes(prop), `transition ${prop}`);
      if (time && !time.startsWith("var(")) assert.ok(ms(time) >= 600, `${prop} ${time} 太快`);
    }
  }
  for (const m of block.matchAll(/animation(?:-duration)?:\s*(?:[a-z-]+\s+)?(\d+m?s)/g)) assert.ok(ms(m[1]) >= 600, m[0]);
});
