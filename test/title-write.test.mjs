// 內頁大標題一筆一筆寫出來：規格 docs/spec-title-write.md（W1–W8）
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { strokeFile, writingPlan, planTitle, LATE_MS } from "../js/title-write.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const exists = (f) => existsSync(new URL(`../${f}`, import.meta.url));
const PAGES = ["about.html", "events.html", "services.html", "gallery.html"];
const titleOf = (html) => html.match(/<h1[^>]*\bdata-write\b[^>]*>([^<]*)<\/h1>/)?.[1].trim();

test("W1: the four inner pages mark their big title and load the writer", () => {
  for (const page of PAGES) {
    const html = read(page);
    assert.ok(titleOf(html), `${page}: h1 has data-write`);
    assert.match(html, /<script type="module" src="js\/title-write\.js"><\/script>/, `${page}: loads js/title-write.js`);
  }
});

// Hanzi Writer 一筆的時間：(筆畫長 + 600) / (3 × speed) 毫秒
const strokeMs = (len, speed) => (len + 600) / (3 * speed);
const totalMs = (chars, plan) => {
  const strokes = chars.flat();
  return strokes.reduce((t, len) => t + strokeMs(len, plan.speed), 0) + plan.strokeGap * (strokes.length - chars.length) + plan.charGap * (chars.length - 1);
};

test("W2: written like a person: one character after another, the whole title in 1.8 s per character", () => {
  const dense = [Array(19).fill(400), Array(8).fill(300), Array(13).fill(350), Array(12).fill(380)]; // 關於道場的筆畫數
  const plan = writingPlan(dense);
  assert.ok(Math.abs(totalMs(dense, plan) - 4 * 1800) < 1, `about ${4 * 1800} ms, got ${totalMs(dense, plan)}`);
  assert.equal(plan.charGap, 280, "a longer pause between characters");
  const meanStroke = dense.flat().reduce((t, len) => t + strokeMs(len, plan.speed), 0) / dense.flat().length;
  assert.ok(Math.abs(plan.strokeGap - meanStroke / 4) < 1e-6, "a short pause between strokes: a quarter of a stroke");
  const sparse = writingPlan([[300], [300]]);
  assert.equal(sparse.speed, 1, "few strokes are never slowed below the natural pace");
  const code = readFileSync(new URL("../js/title-write.js", import.meta.url), "utf8");
  assert.match(code, /for \(const writer of writers\)[\s\S]*?await writer\.animateCharacter\(\)/, "one character at a time");
});

test("W3: every title character has its own stroke file on this site; nothing loads from a CDN", () => {
  assert.equal(strokeFile("關"), "assets/strokes/95dc.json");
  for (const page of PAGES) {
    for (const ch of titleOf(read(page))) assert.ok(exists(strokeFile(ch)), `${page}: ${ch} → ${strokeFile(ch)}`);
  }
  const code = read("js/title-write.js");
  assert.doesNotMatch(code, /https?:\/\//, "no outside URLs");
  assert.match(code, /charDataLoader/, "Hanzi Writer gets our own data, not its jsDelivr default");
  assert.ok(exists("js/vendor/hanzi-writer.esm.js"));
});

test("W4: a character without a stroke file keeps the plain title", () => {
  const have = new Set(["關", "於", "道", "場"]);
  assert.equal(planTitle({ text: "關於道場", has: (c) => have.has(c), elapsed: 300, reducedMotion: false }), "write");
  assert.equal(planTitle({ text: "關於新道場", has: (c) => have.has(c), elapsed: 300, reducedMotion: false }), "plain");
  assert.equal(planTitle({ text: "", has: () => true, elapsed: 300, reducedMotion: false }), "plain");
});

test("W5: reduced motion shows the finished 楷書 without the writing", () => {
  assert.equal(planTitle({ text: "相簿", has: () => true, elapsed: 300, reducedMotion: true }), "draw");
});

test("W6: no flash of the old title; a 2.5 s safety net; too-late data keeps the plain title", () => {
  assert.equal(planTitle({ text: "相簿", has: () => true, elapsed: LATE_MS + 1, reducedMotion: false }), "plain");
  assert.ok(LATE_MS < 2500, "gives up before the CSS safety net shows the plain title");
  const css = read("pages.css");
  const hide = css.match(/@media \(scripting: enabled\)\s*\{\s*h1\[data-write\]:not\(\.ready\)\s*\{([^}]*)\}/);
  assert.ok(hide, "hidden until ready, only when scripts can run");
  assert.match(hide[1], /visibility:\s*hidden/);
  assert.match(hide[1], /animation:\s*title-safety\s+0s\s+2\.5s\s+forwards/);
  assert.match(css, /@keyframes title-safety\s*\{\s*to\s*\{\s*visibility:\s*visible/);
});

test("W7: screen readers still read the title", () => {
  const code = read("js/title-write.js");
  assert.match(code, /setAttribute\("aria-label", text\)/);
  assert.match(code, /setAttribute\("aria-hidden", "true"\)/);
});

test("W8: licences ship with the code and the data", () => {
  assert.match(read("js/vendor/hanzi-writer.LICENSE.txt"), /MIT License/);
  assert.match(read("assets/strokes/ARPHICPL.TXT"), /ARPHIC PUBLIC LICENSE/);
});
