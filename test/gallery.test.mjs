// 相簿（gallery.html）：照片圓環慢轉。規格 docs/spec-gallery-showcase.md（S1–S14）
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { ringRadius, ringSlots, nextAngle, approach, frontAngle, mist, MAX_DT_MS, DEG_PER_SEC, MIN_CARDS } from "../js/showcase.js";
import { visibleAlbums, stepIndex, albumHref, pickAlbum } from "../js/gallery.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const css = () => read("pages.css").replace(/\/\*[\s\S]*?\*\//g, "");
const html = () => read("gallery.html");
const view = () => read("js/gallery-view.js");
const photo = (w, h) => ({ src: "x.webp", thumb: "x-t.webp", w, h, alt: "" });
const albums = [
  { id: "a", title: "瑤池金母聖誕", date: "農曆七月十八", photos: [photo(1600, 1067), photo(1067, 1600)] },
  { id: "b", title: "道場一景", date: "", photos: [photo(1200, 1200)] }
];

test("S1/S10. ring geometry: radius from card width and count (DeSandro), cards fit side by side", () => {
  const r = ringRadius(200, 12, 1);
  assert.ok(Math.abs(r - 100 / Math.tan(Math.PI / 12)) < 1e-9);
  assert.ok(ringRadius(200, 12, 1.2) > r, "gap widens the ring");
  const n = 10, w = 120, R = ringRadius(w, n, 1.18);
  assert.ok(2 * R * Math.sin(Math.PI / n) >= w, "neighbours do not overlap");
  assert.ok(2 * R + w < 700, `phone ring stays compact (${Math.round(2 * R + w)}px)`);
});

test("S2. slow: a full turn takes at least 60 seconds", () => {
  assert.ok(DEG_PER_SEC > 0 && 360 / DEG_PER_SEC >= 60, `${360 / DEG_PER_SEC}s per turn`);
});

test("S3. no jumps: angle grows with elapsed time, but one frame counts at most 50 ms", () => {
  assert.equal(MAX_DT_MS, 50);
  assert.ok(Math.abs(nextAngle(0, 6, 16) - 6 * 0.016) < 1e-9);
  assert.ok(Math.abs(nextAngle(10, 6, 5000) - (10 + 6 * 0.05)) < 1e-9, "after a hidden tab, only one small step");
  assert.equal(nextAngle(10, 6, -20), 10, "clock going backwards does not move it");
});

test("S2. easing: speed glides toward the target every frame, never snaps to it", () => {
  let v = 6;
  const seen = [v];
  for (let k = 0; k < 30; k++) seen.push((v = approach(v, 0, 16, 600)));
  for (let k = 1; k < seen.length; k++) {
    assert.ok(seen[k] < seen[k - 1], "always slower than the frame before");
    assert.ok(seen[k - 1] - seen[k] < 0.5, "never a big drop in one frame");
  }
  assert.ok(seen.at(-1) > 0 && seen.at(-1) < 3, "still gliding after half a second");
  let w = 6;
  for (let k = 0; k < 600; k++) w = approach(w, 0, 16, 600);
  assert.ok(Math.abs(w) < 1e-3, "eventually stops (about 10 s of frames)");
  assert.ok(approach(0, 6, 5000, 600) <= approach(0, 6, MAX_DT_MS, 600) + 1e-9, "a long frame does not jump either");
});

test("S4. fewer than 10 albums: repeat to fill the ring; only the first copy is focusable", () => {
  assert.equal(MIN_CARDS, 10);
  const s = ringSlots(2);
  assert.equal(s.length, 10);
  assert.deepEqual(s.map((x) => x.album), [0, 1, 0, 1, 0, 1, 0, 1, 0, 1]);
  assert.deepEqual(s.filter((x) => !x.clone).map((x) => x.album), [0, 1]);
  assert.equal(ringSlots(3).length, 12, "whole copies only, so the order keeps repeating");
  assert.equal(ringSlots(14).length, 14);
  assert.ok(ringSlots(14).every((x) => !x.clone));
  assert.deepEqual(ringSlots(0), []);
});

test("S6. focus turns the ring the short way so the card faces front", () => {
  const n = 12, step = 360 / n;
  for (const cur of [0, 37, -400, 719, 1000.5]) {
    for (let i = 0; i < n; i++) {
      const t = frontAngle(i, n, cur);
      assert.ok(Math.abs(t - cur) <= 180 + 1e-9, `short way (${cur} → ${t})`);
      const facing = (((i * step + t) % 360) + 360) % 360;
      assert.ok(facing < 1e-9 || 360 - facing < 1e-9, `card ${i} faces front`);
    }
  }
});

test("S7. mist: none at the front, thickest at the back, same on both sides", () => {
  assert.equal(mist(0), 0);
  assert.ok(mist(180) > 0.4 && mist(180) <= 0.7);
  assert.ok(Math.abs(mist(90) - mist(-90)) < 1e-9);
  assert.ok(mist(90) > 0 && mist(90) < mist(180));
  assert.ok(Math.abs(mist(360 + 30) - mist(30)) < 1e-9);
});

test("S5/S12. album links and lookup", () => {
  assert.equal(albumHref("dojo"), "gallery.html?album=dojo");
  assert.equal(albumHref("a b&c"), "gallery.html?album=a%20b%26c");
  const list = visibleAlbums(albums);
  assert.equal(pickAlbum(list, "?album=b").title, "道場一景");
  assert.equal(pickAlbum(list, "?album=nope"), null);
  assert.equal(pickAlbum(list, ""), null);
  assert.deepEqual(visibleAlbums([{ id: "x", title: "空的", photos: [] }]), [], "沒照片的相簿不排");
});

test("S12. the viewer steps through photos and wraps around", () => {
  assert.equal(stepIndex(0, 5, 1), 1);
  assert.equal(stepIndex(4, 5, 1), 0);
  assert.equal(stepIndex(0, 5, -1), 4);
  assert.equal(stepIndex(2, 1, 1), 0);
});

test("the scroll (畫卷) is gone from the gallery", () => {
  const h = html();
  assert.doesNotMatch(h, /scroll-paper|scrollTrack|rod-lane|hang-top|assets\/scroll\//);
  assert.doesNotMatch(css(), /\.scroll-paper|\.rod-lane|@keyframes unroll|@keyframes rod-/);
  assert.ok(!existsSync(new URL("../js/scroll.js", import.meta.url)), "js/scroll.js removed");
});

test("S13. no photos yet: an empty ring of blank cards, no text", () => {
  const h = html();
  assert.doesNotMatch(h, /待填|galleryEmpty/, "no 待填 note");
  const v = view();
  assert.match(v, /function blankCard\(/);
  assert.match(v, /blankCard\(\)[\s\S]{0,80}|map\(\(\) => blankCard\(\)\)/, "blank cards fill the ring");
  assert.match(v, /hint\.hidden = !albums\.length/, "the 點一本相簿 hint only when there are albums");
  // 2026-12-07 使用者：白色空卡片「光害有點嚴重」、只留線框「根本看不到」→ 空白卡片跟有照片的卡片同一種毛玻璃
  const c = css();
  const blank = c.match(/\.album-card\.is-blank\s*\{([^}]*)\}/);
  assert.ok(blank, "blank card rule");
  assert.doesNotMatch(blank[1], /background|opacity/, "same glass as the photo cards, fully visible");
  const inner = c.match(/\.album-card\.is-blank::before\s*\{([^}]*)\}/);
  assert.ok(inner && /rgba\(255,\s*255,\s*255,\s*0?\.\d+\)/.test(inner[1]) && !/#fff\b|white/.test(inner[1]), "the photo spot is a faint pane, not solid white");
});

// S15. 2026-12-07 使用者：白底刺眼 → 選了「淡墨灰配毛玻璃」；切成夜晚時底變深、卡片像星空
test("S15. by day the ring sits on light ink grey with frosted-glass cards; at night a dark stage and starry cards", () => {
  const c = css();
  const wrap = c.match(/\.gallery-wrap:has\(\.showcase:not\(\[hidden\]\)\)\s*\{([^}]*)\}/);
  assert.ok(wrap, "the stage only while the ring is showing (not in an album)");
  assert.match(wrap[1], /--paper:\s*#cfc9bf/, "the mist fades into the grey");
  const day = c.match(/\n\.gallery-wrap:has\(\.showcase:not\(\[hidden\]\)\)::before\s*\{([^}]*)\}/);
  assert.ok(day, "the grey lives on a layer behind the ring");
  assert.match(day[1], /background:[^;]*#cfc9bf/, "light ink grey, not white or sand");
  // 2026-12-07 使用者：上下分層的顏色界線太明顯 → 上面：頁首的霧在下緣慢慢變成灰底的第一個顏色；
  //   下面：頁尾跟灰底同一個顏色、拿掉分隔線，整段接成一片。日夜都一樣
  const top = day[1].match(/linear-gradient\(to bottom, (#[0-9a-f]{6}) 0%/)[1];
  const hero = c.match(/\n\.brand-page:has\(\.showcase:not\(\[hidden\]\)\) \.hero::after\s*\{([^}]*)\}/);
  assert.ok(hero, "the gallery header blends into the stage");
  assert.match(hero[1], new RegExp(`${top} 100%\\)`), "the header ends in the stage's first colour");
  const nightHero = c.match(/html\[data-theme="night"\] \.brand-page:has\(\.showcase:not\(\[hidden\]\)\) \.hero::after\s*\{([^}]*)\}/);
  assert.ok(nightHero, "at night too");
  const bottom = day[1].match(/(#[0-9a-f]{6}) 100%\)/)[1];
  const foot = c.match(/\n\.brand-page:has\(\.showcase:not\(\[hidden\]\)\) footer\s*\{([^}]*)\}/);
  assert.ok(foot, "the gallery footer joins the stage");
  assert.match(foot[1], new RegExp(`background:\\s*${bottom}`), "same colour as the bottom of the stage");
  assert.match(foot[1], /border-top-color:\s*transparent/, "no dividing line");
  assert.match(foot[1], /color:\s*var\(--ink\)/, "dark text stays readable on the grey");
  const card = c.match(/\n\.album-card\s*\{([^}]*)\}/);
  assert.match(card[1], /backdrop-filter:\s*blur\(\d+px\)/, "frosted glass");
  assert.match(card[1], /background:[^;]*rgba\(255,\s*255,\s*255,\s*0?\.\d+\)/, "see-through white");
  const night = c.match(/html\[data-theme="night"\] \.gallery-wrap:has\(\.showcase:not\(\[hidden\]\)\)::before\s*\{([^}]*)\}/);
  assert.ok(night, "a night stage");
  assert.doesNotMatch(night[1], /#cfc9bf/, "no light grey at night");
  const stars = c.match(/html\[data-theme="night"\] \.album-card\s*\{([^}]*)\}/);
  assert.ok(stars, "night cards");
  assert.ok((stars[1].match(/radial-gradient\(\s*[12](\.\d+)?px/g) || []).length >= 6, "a sprinkle of tiny stars (1–2.9 px)");
  assert.doesNotMatch(stars[1], /animation/, "the stars stay still (優雅不躁動)");
});

test("S5/S8/S11. page structure: a list of links, a pause button, a viewer, noscript note", () => {
  const h = html();
  assert.match(h, /<ul[^>]*id="albumRing"/, "cards live in a real list");
  assert.match(h, /<button[^>]*id="ringPause"[^>]*aria-pressed="false"/, "pause button (WCAG 2.2.2)");
  assert.match(h, /<p class="showcase-hint" id="showcaseHint"/);
  assert.match(h, /<dialog[^>]*class="viewer"/, "a photo viewer");
  assert.match(h, /<noscript>[\s\S]*?<\/noscript>/, "noscript note");
  assert.match(h, /<a[^>]*href="gallery\.html"[^>]*data-t="t\d+"[^>]*>[^<]*回相簿/, "back link in the album view");
  assert.match(h, /<script type="module" src="js\/gallery-view\.js"><\/script>/);
  const v = view();
  assert.match(v, /albumHref\(/, "cards link to the album");
  assert.match(v, /aria-hidden", "true"/, "copies are hidden from screen readers");
  assert.match(v, /tabIndex = -1/, "copies are skipped by Tab");
  assert.match(v, /aria-label/, "cards read the album name");
});

test("S9/S11/S14. 3D only when enhanced; reduced motion = still grid; offscreen = no turning", () => {
  const c = css();
  assert.match(c, /\.album-ring\s*\{[^}]*display:\s*grid/, "plain grid by default");
  assert.match(c, /\.showcase\.is-ring \.album-ring\s*\{[^}]*transform-style:\s*preserve-3d/, "3D only with is-ring");
  assert.match(c, /\.showcase\.is-ring\s*\{[^}]*perspective:/);
  assert.match(c, /\.showcase\.is-ring\s*\{[^}]*overflow:\s*(hidden|clip)/, "the ring never widens the page");
  const v = view();
  assert.match(v, /matchMedia\("\(prefers-reduced-motion: reduce\)"\)/);
  assert.match(v, /addEventListener\("change"/, "follows the setting when it changes");
  assert.match(v, /IntersectionObserver/);
  assert.match(v, /requestAnimationFrame/);
  assert.doesNotMatch(v, /setInterval/, "frames come from the browser, not a timer");
});

test("S2/S6. hover and focus slow the ring down; focus brings the card to the front", () => {
  const v = view();
  for (const ev of ["pointerenter", "pointerleave", "focusin", "focusout"]) assert.match(v, new RegExp(`"${ev}"`), ev);
  assert.match(v, /frontAngle\(/);
  assert.match(v, /approach\(/);
  assert.match(v, /nextAngle\(/);
});
