// 寫字的共用工具 js/brush-write.js。規格 docs/spec-creed-write.md（B1–B6）
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { strokeFile, writingPlan, planTitle, hiddenFor, loadWriter, LATE_MS } from "../js/brush-write.js";

const url = (f) => new URL(`../${f}`, import.meta.url);
const read = (f) => readFileSync(url(f), "utf8");

test("B1. 內頁大標題一進來就是原本的字，不藏、不寫", () => {
  for (const page of ["about.html", "events.html", "services.html", "gallery.html"]) {
    assert.doesNotMatch(read(page), /data-write|title-write|brush-write|hanzi/, page);
  }
  assert.doesNotMatch(read("pages.css"), /data-write|title-safety/);
  assert.ok(!existsSync(url("js/title-write.js")));
});

// Hanzi Writer 一筆的時間：(筆畫長 + 600) / (3 × speed) 毫秒
const strokeMs = (len, speed) => (len + 600) / (3 * speed);
const totalMs = (chars, plan) => {
  const strokes = chars.flat();
  return strokes.reduce((t, len) => t + strokeMs(len, plan.speed), 0) + plan.strokeGap * (strokes.length - chars.length) + plan.charGap * (chars.length - 1);
};

test("B2. 像人在寫：一個字寫完才寫下一個，筆跟筆停一下，字跟字停久一點", () => {
  const dense = [Array(19).fill(400), Array(8).fill(300), Array(13).fill(350), Array(12).fill(380)];
  const plan = writingPlan(dense, 1400);
  assert.ok(Math.abs(totalMs(dense, plan) - 4 * 1400) < 1);
  assert.equal(plan.charGap, 280);
  const meanStroke = dense.flat().reduce((t, len) => t + strokeMs(len, plan.speed), 0) / dense.flat().length;
  assert.ok(Math.abs(plan.strokeGap - meanStroke / 4) < 1e-6, "筆跟筆停：一筆的四分之一");
  assert.equal(writingPlan([[300], [300]], 1400).speed, 1, "筆畫少的字不會被拉得比自然速度慢");
  assert.match(read("js/brush-write.js"), /for \(const writer of writers\)[\s\S]*?await writer\.animateCharacter\(\)/);
});

test("B3. 工具和筆順檔都在自己的網站，授權跟著放", () => {
  assert.equal(strokeFile("慈"), "assets/strokes/6148.json");
  assert.doesNotMatch(read("js/brush-write.js"), /https?:\/\//);
  for (const f of ["js/home-title.js", "js/creed-write.js"]) assert.match(read(f), /charDataLoader/, `${f}：給自己的資料，不讓 Hanzi Writer 去 jsDelivr 拿`);
  assert.match(read("js/vendor/hanzi-writer.LICENSE.txt"), /MIT License/);
  assert.match(read("assets/strokes/ARPHICPL.TXT"), /ARPHIC PUBLIC LICENSE/);
});

test("B4. 有一個字沒有筆順檔，整段就不寫；減少動畫直接畫好", () => {
  const have = new Set(["慈", "惠"]);
  const plan = (o) => planTitle({ text: "慈惠", has: (c) => have.has(c), elapsed: 300, reducedMotion: false, ...o });
  assert.equal(plan({}), "write");
  assert.equal(plan({ text: "慈惠堂" }), "plain");
  assert.equal(plan({ text: "" }), "plain");
  assert.equal(plan({ reducedMotion: true }), "draw");
});

test("B5. 筆順檔和寫字工具同時下載，都到了才決定", async () => {
  const asked = [];
  let letGo;
  const gate = new Promise((r) => (letGo = r));
  const win = { fetch: async (u) => (asked.push(u), await gate, { ok: true, json: async () => ({ medians: [] }) }) };
  const importWriter = async () => (asked.push("writer"), { default: "HW" });
  const loading = loadWriter(win, ["慈", "惠", "慈"], importWriter);
  await new Promise((r) => setTimeout(r));
  assert.deepEqual(asked.sort(), ["assets/strokes/60e0.json", "assets/strokes/6148.json", "writer"], "都先開口要了，同一個字只要一次");
  letGo();
  const { strokes, HanziWriter } = await loading;
  assert.equal(HanziWriter, "HW");
  assert.equal(strokes.size, 2);
  for (const f of ["js/home-title.js", "js/creed-write.js"]) {
    assert.match(read(f), /await loadWriter\([\s\S]*?planTitle\(\{/, `${f}：都到了才決定`);
    assert.doesNotMatch(read(f), /await import\(/, `${f}：決定之後不再等工具`);
  }
});

test("B6. 等太久就不換；時間跟 CSS 保底用同一個鐘", () => {
  assert.equal(planTitle({ text: "慈", has: () => true, elapsed: LATE_MS + 1, reducedMotion: false }), "plain");
  assert.ok(LATE_MS < 2500, "比 2.5 秒保底早放棄");
  const win = { performance: { now: () => 3900 } };
  assert.equal(hiddenFor(win, { getAnimations: () => [{ currentTime: 1800 }] }), 1800);
  assert.equal(hiddenFor(win, { getAnimations: () => [{ currentTime: null }] }), 0, "保底還沒開始數");
  assert.equal(hiddenFor(win, { getAnimations: () => [] }), 3900, "沒有保底可以看：照舊從點進網址算");
  assert.equal(hiddenFor(win, {}), 3900, "舊瀏覽器");
});
