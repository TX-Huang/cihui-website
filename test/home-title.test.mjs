// 首頁大標題「慈惠道場」用楷書一筆一筆寫出來。規格 docs/spec-home-title-write.md（H1–H7）
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { writingPlan, medianLength } from "../js/brush-write.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const exists = (p) => existsSync(new URL(`../${p}`, import.meta.url));
const homeTitle = () => (exists("js/home-title.js") ? read("js/home-title.js") : "");
const strokesOf = (ch) => JSON.parse(read(`assets/strokes/${ch.codePointAt(0).toString(16)}.json`));
const TITLE = [..."慈惠道場"];

// Hanzi Writer 一筆的時間：(長度 + 600) / (3 × speed)，見 js/brush-write.js 的 writingPlan
function totalMs(lengths, plan) {
  const strokes = lengths.flat();
  const drawing = strokes.reduce((t, len) => t + (len + 600) / (3 * plan.speed), 0);
  return drawing + plan.strokeGap * (strokes.length - lengths.length) + plan.charGap * (lengths.length - 1);
}

test("H1. 一個字一個字寫，每個字大約 1.4 秒；香檳金、留著金色光暈", async () => {
  const { HOME_MS_PER_CHAR } = await import("../js/home-title.js");
  assert.equal(HOME_MS_PER_CHAR, 1400);
  const lengths = TITLE.map((ch) => strokesOf(ch).medians.map(medianLength));
  const plan = writingPlan(lengths, HOME_MS_PER_CHAR);
  assert.ok(Math.abs(totalMs(lengths, plan) - 1400 * TITLE.length) < 1, `整句 ${Math.round(totalMs(lengths, plan))} 毫秒`);
  assert.match(homeTitle(), /writingPlan\([^)]*HOME_MS_PER_CHAR\)/);
  assert.match(homeTitle(), /writeOneByOne\(win, writers, pace\.charGap\)/, "寫完一個字才寫下一個");
  assert.match(read("js/brush-write.js"), /for \(const writer of writers\) \{\s*await writer\.animateCharacter\(\)/);
  const css = read("home.css");
  assert.match(css, /\.hero h1\.written \.ch svg \{[^}]*filter: drop-shadow\(0 0 30px rgba\(230, 203, 156, 0\.35\)\)/, "金色光暈");
  assert.match(css, /\.hero h1\.written \.ch path\[clip-path\] \{\s*stroke: currentColor;/, "筆畫跟著標題的香檳金");
});

test("H2b. 0.8 秒從開場動畫開始算：網路慢的時候也是標誌先出來", () => {
  assert.match(homeTitle(), /const opened = win\.performance\.now\(\);/);
  assert.match(homeTitle(), /HOME_START_MS - \(win\.performance\.now\(\) - opened\)/);
  const page = read("index.html");
  assert.ok(page.indexOf('src="js/home.js"') < page.indexOf('src="js/home-title.js"'), "home.js（標誌）先跑");
});

test("H11. 第一次打開也來得及寫：筆順檔和寫字的程式在頁面開頭先下載", () => {
  const page = read("index.html");
  for (const ch of TITLE) assert.ok(page.includes(`<link rel="preload" as="fetch" crossorigin href="assets/strokes/${ch.codePointAt(0).toString(16)}.json" />`), ch);
  for (const f of ["js/brush-write.js", "js/vendor/hanzi-writer.esm.js"]) assert.ok(page.includes(`<link rel="modulepreload" href="${f}" />`), f);
  assert.match(homeTitle(), /elapsed: hiddenFor\(win, boxes\[0\]\)/, "從藏起來開始算，不從點進網址算");
});

test("H2. 開場 0.8 秒才開始寫，取代原本的模糊淡入", async () => {
  const { HOME_START_MS } = await import("../js/home-title.js");
  assert.equal(HOME_START_MS, 800);
  assert.doesNotMatch(read("js/home.js"), /\.hero h1 \.ch/, "GSAP 不再淡入那四個字");
  assert.match(read("index.html"), /<script type="module" src="js\/home-title\.js"><\/script>/);
});

test("H8. 四個字寫完，下面的字才出來", async () => {
  const { PLAIN_DONE_MS } = await import("../js/home-title.js");
  assert.equal(PLAIN_DONE_MS, 2400, "照原字型淡入：最後一個字 1.64 秒開始、淡 1.6 秒，差不多 2.4 秒看清楚");
  const js = homeTitle();
  assert.match(js, /await writeOneByOne\(win, writers, pace\.charGap\);\s*\}\s*announceDone\(win, h1\)/, "寫完最後一個字才說寫完");
  assert.match(js, /function announceDone\(win, h1\) \{\s*h1\.classList\.add\("done"\);\s*h1\.dispatchEvent\(new win\.Event\("title-done"\)\);/);
  const home = read("js/home.js");
  assert.match(home, /const afterTitle = gsap\.timeline\(\{ paused: true/, "下面的字先停著");
  assert.match(home, /title\.classList\.contains\("done"\)/, "寫字比 home.js 先寫完也接得到");
  assert.match(home, /addEventListener\("title-done", \(\) => afterTitle\.play\(\)/);
});

test("H10. 下面五樣跟寫字同一個節拍：一拍一樣、淡入也是一拍", async () => {
  const { HOME_MS_PER_CHAR } = await import("../js/home-title.js");
  const home = read("js/home.js");
  const beat = Number(home.match(/const BEAT = ([\d.]+);/)?.[1]);
  assert.equal(beat * 1000, HOME_MS_PER_CHAR, "一拍＝寫一個字的時間");
  assert.match(home, /\.fromTo\("\.verse",[^\n]*duration: BEAT[^\n]*, 0 \* BEAT\)/, "詩句第 0 拍");
  assert.match(home, /\.fromTo\("\.gold-rule",[^\n]*duration: BEAT[^\n]*, 1 \* BEAT\)/, "金線第 1 拍");
  assert.match(home, /\.fromTo\("\.sub",[^\n]*duration: BEAT[^\n]*, 2 \* BEAT\)/, "介紹第 2 拍");
  assert.match(home, /\.fromTo\("\.hero \.actions",[^\n]*duration: BEAT[^\n]*, 3 \* BEAT\)/, "按鈕第 3 拍");
  assert.match(home, /\.fromTo\("\.scroll-hint",[^\n]*duration: BEAT[^\n]*, 4 \* BEAT\)/, "向下探索第 4 拍");
});

test("H3. 寫不了就照原本的字型淡入，2.5 秒保底一定看得到", () => {
  const css = read("home.css");
  assert.match(css, /@media \(scripting: enabled\) \{\s*\.hero h1\[data-brush\]:not\(\.ready\) \.ch \{\s*visibility: hidden;\s*animation: home-title-in 1\.6s 2\.5s[^;]*forwards;/);
  assert.match(css, /\.hero h1\[data-brush\]\.ready:not\(\.written\) \.ch \{\s*animation: home-title-in 1\.6s/, "寫不了：原本的字淡入");
  assert.match(css, /@keyframes home-title-in \{\s*from \{[^}]*visibility: visible;[^}]*opacity: 0;/);
  assert.doesNotMatch(css, /\.js-motion \.hero h1 \.ch/, "不再靠 GSAP 把字變出來");
  const js = homeTitle();
  assert.match(js, /planTitle\(/, "缺筆順檔、太晚到：照 planTitle 留原本的字");
  assert.match(js, /\.catch\(/, "寫字工具壞了也要把字放回去");
});

test("H4. 減少動畫：直接畫好的楷書，不寫", () => {
  const js = homeTitle();
  assert.match(js, /showCharacter: plan === "draw"/);
  assert.match(js, /if \(plan === "write"\)/);
  assert.match(read("home.css"), /@media \(prefers-reduced-motion: reduce\) \{[^@]*\.hero h1\[data-brush\] \.ch \{\s*animation-duration: 0s/);
});

test("H5. 讀螢幕軟體照舊唸 aria-label，寫字的小方塊藏起來", () => {
  assert.match(read("index.html"), /<h1 aria-label="慈惠道場" data-brush>(?:<span class="ch" aria-hidden="true" data-t="t\d+">.<\/span>){4}<\/h1>/);
  assert.doesNotMatch(homeTitle(), /aria-label/, "不動 h1 的 aria-label");
});

test("H6. 寫的是頁面上現在那四個字", () => {
  const js = homeTitle();
  assert.match(js, /querySelectorAll\("\.ch"\)/);
  assert.match(js, /\.textContent\.trim\(\)/);
  assert.doesNotMatch(js, /慈|惠/, "字不寫死在程式裡");
});

test("H7. 四個字都有筆順檔；抓筆順的工具也讀首頁", () => {
  for (const ch of TITLE) assert.ok(strokesOf(ch).medians.length > 0, `${ch} 的筆順檔`);
  const tool = read("tools/fetch-strokes.mjs");
  assert.match(tool, /index\.html/);
  assert.match(tool, /data-brush/);
});
