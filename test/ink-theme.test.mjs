// 內頁日／夜主題，夜色像墨暈開：規格 docs/spec-ink-theme.md（N1–N10）
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";
import { inkSquare, inkKeyframes, INK_FRAMES, INK_MS, INK_EASING } from "../js/theme-switch.js";
import { NOT_REPLACEABLE } from "../js/asset-slots.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const PAGES = ["about.html", "events.html", "gallery.html", "celebration.html", "household.html"];
const NOT_YET = ["index.html", "services.html", "admin.html", "asset-admin.html", "lamp-admin.html", "celebration-admin.html"];

test("N1: the public inner pages get the night theme; home, services and the admin pages do not", () => {
  for (const page of PAGES) {
    const html = read(page);
    assert.match(html, /<link rel="stylesheet" href="theme\.css" \/>/, `${page}: theme.css`);
    assert.match(html, /<script type="module" src="js\/theme-switch\.js"><\/script>/, `${page}: theme-switch.js`);
  }
  for (const page of NOT_YET) assert.doesNotMatch(read(page), /theme\.css|theme-switch\.js|theme-early\.js/, `${page} stays as it is`);
});

test("N2: a 44 px round button that says what it will do and whether night is on", () => {
  const code = read("js/theme-switch.js");
  assert.match(code, /setAttribute\("aria-label"/);
  assert.match(code, /setAttribute\("aria-pressed"/);
  const rule = read("theme.css").match(/\.theme-toggle\s*\{([^}]*)\}/)[1];
  assert.match(rule, /width:\s*44px/);
  assert.match(rule, /height:\s*44px/);
});

const SCREENS = [[370, 820, 390, 844], [1250, 780, 1280, 800], [10, 10, 1280, 800], [195, 422, 390, 844]];

test("N3: one ink frame, centred on the button, always covers the whole screen", () => {
  for (const [x, y, w, h] of SCREENS) {
    const half = inkSquare(x, y, w, h) / 2;
    const where = `(${x},${y}) in ${w}×${h}`;
    assert.ok(x - half <= 0 && x + half >= w, `${where}: left and right edges`);
    assert.ok(y - half <= 0 && y + half >= h, `${where}: top and bottom edges`);
  }
});

test("N3: the ink plays every frame of the sheet, evenly, from the button", () => {
  const [x, y, w, h] = SCREENS[0];
  const s = inkSquare(x, y, w, h);
  const { maskSize, maskPosition } = inkKeyframes(x, y, w, h);
  assert.deepEqual(maskSize, [`${s * INK_FRAMES}px ${s}px`, `${s * INK_FRAMES}px ${s}px`]);
  assert.deepEqual(maskPosition, [`${x - s / 2}px ${y - s / 2}px`, `${x - s / 2 - (INK_FRAMES - 1) * s}px ${y - s / 2}px`]);
  const code = read("js/theme-switch.js");
  // steps(n, jump-none) stops at n positions 0, 1/(n-1), …, 1 (https://drafts.csswg.org/css-easing/#step-easing-functions)
  const n = Number(INK_EASING.match(/^steps\((\d+), jump-none\)$/)[1]);
  const shift = (INK_FRAMES - 1) * s;
  for (let k = 0; k < n; k++) {
    const cells = ((k / (n - 1)) * shift) / s;
    assert.ok(Math.abs(cells - Math.round(cells)) < 1e-9, `stop ${k} lands ${cells.toFixed(3)} cells in: between two frames`);
  }
  assert.equal(n, INK_FRAMES, "every frame gets shown");
  assert.match(code, /easing: INK_EASING/);
  assert.doesNotMatch(code, /cubic-bezier/, "no easing that covers the screen in the first third");
  assert.ok(INK_MS >= 1600 && INK_MS <= 2200, `about 1.8 s, got ${INK_MS}`);
  assert.equal(Number(read("tools/make_ink_bleed.py").match(/^FRAMES = (\d+)/m)[1]), INK_FRAMES, "sheet and code agree on the frame count");
});

function earlyTheme(saved, systemDark) {
  const html = { dataset: {} };
  const context = {
    document: { documentElement: html },
    localStorage: { getItem: () => saved },
    matchMedia: (q) => ({ matches: q === "(prefers-color-scheme: dark)" && systemDark })
  };
  vm.runInNewContext(read("js/theme-early.js"), context);
  return html.dataset.theme;
}

test("N4: remembers the choice; without one, follows the device's dark setting", () => {
  assert.equal(earlyTheme("night", false), "night");
  assert.equal(earlyTheme("day", true), "day");
  assert.equal(earlyTheme(null, true), "night");
  assert.equal(earlyTheme(null, false), "day");
  assert.match(read("js/theme-switch.js"), /localStorage\.setItem\("cihui-theme"/);
});

test("N5: no flash: the theme is decided in <head> before anything is drawn", () => {
  for (const page of PAGES) {
    const head = read(page).split("</head>")[0];
    assert.match(head, /<script src="js\/theme-early\.js"><\/script>/, `${page}: a plain (blocking) script in <head>`);
  }
});

test("N6: reduced motion or no View Transitions: switch straight away", () => {
  const code = read("js/theme-switch.js");
  assert.match(code, /if \(!doc\.startViewTransition \|\| reduced\) return apply\(next\)/);
  assert.match(code, /prefers-reduced-motion: reduce/);
});

test("N7: the ink only plays when the button is pressed, not on page changes", () => {
  const css = read("theme.css").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of css.matchAll(/([^{}]*::view-transition-(?:old|new)\(root\)[^{}]*)\{/g)) {
    for (const sel of m[1].split(",")) assert.match(sel.trim(), /^html\.ink-switching::view-transition/, sel.trim());
  }
  assert.match(read("js/theme-switch.js"), /classList\.remove\("ink-switching"\)/);
});

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [lum(hex(a)), lum(hex(b))].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test("N8: night text is readable: every text colour on every night background is at least 4.5:1", () => {
  const night = read("theme.css").match(/html\[data-theme="night"\] body\.brand-page\s*\{([^}]*)\}/)[1];
  const colours = Object.fromEntries([...night.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
  const v = (name) => colours[name];
  for (const text of ["ink", "ink-soft", "gold-ink", "navy"]) {
    for (const bg of ["ivory", "paper-beige", "cream"]) {
      const ratio = contrast(v(text), v(bg));
      assert.ok(ratio >= 4.5, `--${text} on --${bg}: ${ratio.toFixed(2)}`);
    }
  }
});

test("N9: the 楷書 title strokes follow the text colour", () => {
  assert.match(read("pages.css"), /h1\[data-write\] \.title-char path\[clip-path\]\s*\{\s*stroke:\s*currentColor/);
});

test("N10: the ink frame sheet is made by a script that checks itself, and is listed as not replaceable", () => {
  const script = read("tools/make_ink_bleed.py");
  assert.match(script, /raise SystemExit\(f?"ink shrinks/, "checks the ink never shrinks from one frame to the next");
  assert.match(script, /raise SystemExit\("last frame/, "checks the last frame is completely covered");
  assert.ok(existsSync(new URL("../assets/ink-bleed.webp", import.meta.url)));
  assert.match(read("theme.css"), /url\("assets\/ink-bleed\.webp"\)/);
  assert.doesNotMatch(read("theme.css"), /ink-mask/, "the old single blot is gone");
  assert.ok(NOT_REPLACEABLE.some((r) => r.match.test("assets/ink-bleed.webp") && r.why.length > 10));
});
