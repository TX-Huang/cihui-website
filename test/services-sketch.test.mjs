// 服務頁改成淡彩水墨手繪：規格 docs/spec-services-sketch.md（K1–K8）
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { untag } from "./untag.mjs";
import { SCENES, PAPER, sketchFrame, LINE_MS, COLOR_AT, SKETCH_MS } from "../js/story.js";
import { SLOTS, NOT_REPLACEABLE } from "../js/asset-slots.js";

const root = new URL("../", import.meta.url);
const read = (f) => untag(readFileSync(new URL(f, root), "utf8"));
const html = read("services.html");
const css = read("story.css");
const view = read("js/story-view.js");
const scenes = [...html.matchAll(/<section class="scene"[^>]*data-scene="([a-z]+)"[^>]*>([\s\S]*?)<\/section>/g)].map((m) => ({ id: m[1], body: m[2] }));
const rule = (selector) => {
  const at = css.indexOf(`${selector} {`);
  return at < 0 ? "" : css.slice(at, css.indexOf("}", at) + 1);
};

test("K1: every scene has one picture: line art underneath, colour on top, files made at 900 px", () => {
  assert.equal(scenes.length, 8);
  for (const { id, body } of scenes) {
    const sketch = body.match(/<div class="sketch">([\s\S]*?)<\/div>/)?.[1] ?? "";
    assert.ok(sketch, `${id}: has a .sketch`);
    const line = sketch.match(/<img class="sketch-line" src="assets\/story\/scene-([a-z]+)-line\.webp" alt="" width="900" height="1200"[^>]*>/);
    const colour = sketch.match(/<img class="sketch-color" src="assets\/story\/scene-([a-z]+)-color\.webp" alt="([^"]+)" width="900" height="1200"[^>]*>/);
    assert.ok(line && line[1] === id, `${id}: line art, decorative`);
    assert.ok(colour && colour[1] === id, `${id}: colour picture`);
    assert.ok(colour[2].length >= 8, `${id}: the colour picture says what is in it`);
    assert.ok(sketch.indexOf("sketch-line") < sketch.indexOf("sketch-color"), `${id}: colour sits on top`);
    for (const layer of ["line", "color"]) assert.ok(existsSync(new URL(`assets/story/scene-${id}-${layer}.webp`, root)), `${id}-${layer} file`);
  }
});

test("K1: the old small pictures are gone; the year line in the last scene stays", () => {
  for (const old of ["orb", "lamp-light", "art-cloud", "handover", "merge-stage", "art-peach", 'class="lotus"']) assert.ok(!html.includes(old), `${old} removed`);
  assert.match(scenes.at(-1).body, /id="planLine"/);
});

test("K2: the page is the paper the pictures fade into; text stays readable", () => {
  assert.equal(PAPER.toLowerCase(), "#f7f2e8", "the colour the illustrations fade into (AI Video measured the corners at 247,242,232)");
  for (const s of SCENES) assert.equal(s.bg, PAPER, `${s.id}: paper background`);
});

test("K3: the picture draws itself by time once the scene starts: line first, then colour", () => {
  assert.deepEqual(sketchFrame(0), { line: 0, color: 0 });
  assert.equal(sketchFrame(LINE_MS).line, 1, "line art done");
  assert.equal(sketchFrame(COLOR_AT).color, 0, "colour waits");
  assert.ok(COLOR_AT < LINE_MS, "colour starts before the last stroke, so it flows on");
  assert.deepEqual(sketchFrame(SKETCH_MS), { line: 1, color: 1 });
  assert.deepEqual(sketchFrame(1e9), { line: 1, color: 1 }, "never past done");
  let last = sketchFrame(0);
  for (let ms = 50; ms <= SKETCH_MS; ms += 50) {
    const f = sketchFrame(ms);
    assert.ok(f.line >= last.line && f.color >= last.color, `never goes back (${ms} ms)`);
    last = f;
  }
  assert.match(view, /play\(SKETCH_MS, \(t\) => drawSketch\(s\.el, t\)\)/, "played by time, not by the scroll bar");
  assert.match(view, /drawSketch\(s\.el, SKETCH_MS\)/, "a scene left half-way is drawn in full");
});

test("K4: colour spreads from where the light is in each scene", () => {
  for (const s of SCENES) {
    assert.ok(Array.isArray(s.light) && s.light.length === 2, `${s.id}: has a light point`);
    for (const v of s.light) assert.ok(v >= 0 && v <= 100, `${s.id}: in percent`);
  }
  assert.match(view, /--lx/);
  assert.match(view, /--ly/);
  assert.match(rule(".story.is-live .sketch-color"), /radial-gradient\(circle at var\(--lx\) var\(--ly\)/);
});

test("K5: covered only while the story plays; no JavaScript, reduced motion and print show the colour picture", () => {
  for (const m of css.matchAll(/([^{}]*)\{[^}]*mask-image/g)) assert.match(m[1], /\.is-live/, `masks only when live: ${m[1].trim()}`);
  const print = css.slice(css.indexOf("@media print"));
  assert.match(print, /\.sketch-line,\s*\.story\.is-live \.sketch-color\s*\{[^}]*mask-image:\s*none !important/);
});

test("K6: phone puts the picture above the words; wide screens side by side, swapping sides", () => {
  const wide = css.slice(css.indexOf("@media (min-width: 900px)"));
  assert.match(wide, /\.story\.is-live \.stage\s*\{[^}]*flex-direction:\s*row/);
  assert.match(wide, /\.story\.is-live \.scene:nth-of-type\(even\) \.stage\s*\{[^}]*flex-direction:\s*row-reverse/);
  for (const { id, body } of scenes) assert.ok(body.indexOf('class="art"') < body.indexOf('class="words"'), `${id}: picture comes first`);
});

test("K7: the pictures cannot be swapped one by one in the asset admin; unused small pictures leave the list", () => {
  for (const { id } of scenes)
    for (const layer of ["line", "color"]) {
      const n = NOT_REPLACEABLE.find((r) => r.match.test(`assets/story/scene-${id}-${layer}.webp`));
      assert.ok(n && n.why.includes("make_story_layers.py"), `${id}-${layer}`);
    }
  for (const gone of ["cloud-wisp", "peach-tree", "lotus-bud", "lotus-open"]) assert.ok(!SLOTS.some((s) => s.path.includes(gone)), `${gone} slot removed`);
  assert.ok(existsSync(new URL("tools/make_story_layers.py", root)));
});
