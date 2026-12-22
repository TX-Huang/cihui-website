// 首頁的道場宗旨用筆順寫出來。規格 docs/spec-creed-write.md（C1–C8）
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { untag } from "./untag.mjs";
import { strokeFile, medianLength, writingPlan } from "../js/brush-write.js";

const url = (f) => new URL(`../${f}`, import.meta.url);
const read = (f) => (existsSync(url(f)) ? readFileSync(url(f), "utf8") : "");
const code = () => read("js/creed-write.js");
const lib = () => import("../js/creed-write.js");
const phrases = () => [...untag(read("index.html")).matchAll(/<span class="phrase">([^<]+)<\/span>/g)].map((m) => m[1]);
const HAN = /\p{Script=Han}/u;
const chars = () => [...phrases().join("")].filter((c) => HAN.test(c));

test("C1. 捲到看得見才寫，一個字接一個字，只寫一次", () => {
  assert.match(read("index.html"), /<script type="module" src="js\/creed-write\.js"><\/script>/);
  assert.match(code(), /IntersectionObserver/);
  assert.match(code(), /\.disconnect\(\)/, "只寫一次");
  assert.match(code(), /writeOneByOne\(win, writers, pace\.charGap\)/);
});

test("C2. 還沒寫到的字先用淡字墊著", () => {
  assert.match(code(), /showOutline: true/);
  assert.match(code(), /outlineColor: style\.getPropertyValue\("--guide"\)/);
  assert.match(read("home.css"), /\.creed\s*\{\s*--guide:\s*#[0-9a-f]{6};/);
});

test("C3. 每個字平均 0.7 秒，20 個字約 14 秒（標點停頓另外算）", async () => {
  const { CREED_MS_PER_CHAR } = await lib();
  assert.equal(CREED_MS_PER_CHAR, 700);
  assert.equal(chars().length, 20);
  const lengths = chars().map((ch) => JSON.parse(read(strokeFile(ch))).medians.map(medianLength));
  const plan = writingPlan(lengths, CREED_MS_PER_CHAR);
  const strokes = lengths.flat();
  const total = strokes.reduce((t, l) => t + (l + 600) / (3 * plan.speed), 0) + plan.strokeGap * (strokes.length - 20) + plan.charGap * 19;
  assert.ok(Math.abs(total - 14000) < 1, `${Math.round(total)} 毫秒`);
});

test("C4. 標點不用筆順寫，先淡、寫到才變深", async () => {
  const { splitPhrase } = await lib();
  assert.deepEqual(splitPhrase("以道，"), [{ text: "以", han: true }, { text: "道", han: true }, { text: "，", han: false }]);
  assert.deepEqual(splitPhrase("根；。"), [{ text: "根", han: true }, { text: "；", han: false }, { text: "。", han: false }]);
});

test("C4b. 照順序一個一個來：標點排在它前面那個字後面", async () => {
  const { inOrder } = await lib();
  const log = [];
  const mark = { classList: { add: (c) => log.push(`，${c}`) } };
  for (const step of inOrder([{ writer: { animateCharacter: async () => log.push("根") } }, { mark }, { writer: { animateCharacter: async () => log.push("以") } }])) await step.animateCharacter();
  assert.deepEqual(log, ["根", "，inked", "以"]);
  const css = read("home.css");
  assert.match(css, /\.creed \.mark\s*\{[^}]*color: var\(--guide\);[^}]*transition: color/);
  assert.match(css, /\.creed \.mark\.inked\s*\{\s*color: inherit;/);
});

test("C6b. 「為」是使用者給的寫法（9 畫），不是古字形「爲」", () => {
  assert.equal(JSON.parse(read(strokeFile("為"))).strokes.length, 9);
  assert.match(read("assets/strokes/README.md"), /animCJK/);
  assert.match(read("assets/strokes/LGPL.txt"), /LESSER GENERAL PUBLIC LICENSE/);
});

test("C5. 已經在畫面上就不換字", async () => {
  const { offScreen } = await lib();
  assert.equal(offScreen({ top: 900, bottom: 1030 }, 800), true, "在下面，還沒捲到");
  assert.equal(offScreen({ top: -300, bottom: -10 }, 800), true, "已經捲過去");
  assert.equal(offScreen({ top: 790, bottom: 920 }, 800), false, "露出一點點也算看到");
  assert.equal(offScreen({ top: 100, bottom: 230 }, 800), false);
  assert.match(code(), /if \([^)]*!offScreen\(/);
});

test("C6. 每個字都有筆順檔；壞了就放回原本的字；抓筆順的工具也讀這句", () => {
  for (const ch of chars()) assert.ok(existsSync(url(strokeFile(ch))), `${ch} → ${strokeFile(ch)}`);
  assert.match(code(), /\.catch\(/);
  assert.match(read("tools/fetch-strokes.mjs"), /class="phrase"/);
});

test("C7. 減少動畫直接畫好；讀螢幕軟體唸整句", () => {
  assert.match(code(), /showCharacter: plan === "draw"/);
  assert.match(code(), /setAttribute\("aria-label", /);
  assert.match(code(), /setAttribute\("aria-hidden", "true"\)/);
});

test("C8. 楷書每個字佔的寬度跟原本一樣（1 字寬＋0.12 字距）", () => {
  const css = read("home.css");
  assert.match(css, /\nh2 \{[^}]*letter-spacing: 0\.12em/);
  assert.match(css, /\.creed \.brush\s*\{[^}]*display: inline-block;[^}]*width: 1\.12em;/);
});
