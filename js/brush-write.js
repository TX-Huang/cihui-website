// 照筆順寫字的共用工具：首頁「慈惠道場」（js/home-title.js）和道場宗旨（js/creed-write.js）用。規格 docs/spec-creed-write.md（B1–B6）、測試 test/brush-write.test.mjs。

export const LATE_MS = 2400; // 比 home.css 的 2.5 秒保底早放棄（B6）
const CHAR_GAP_MS = 280;
const STROKE_GAP_RATIO = 0.25;

export const strokeFile = (ch) => `assets/strokes/${ch.codePointAt(0).toString(16)}.json`;

// 一筆的長度＝筆畫中線（medians）折線的長度，跟 Hanzi Writer 的 stroke.getLength() 一樣
export const medianLength = (points) => points.slice(1).reduce((t, [x, y], i) => t + Math.hypot(x - points[i][0], y - points[i][1]), 0);

// 每個字的筆畫長度 → 寫多快、筆跟筆停多久（B2）。Hanzi Writer 一筆的時間是 (長度 + 600) / (3 × speed) 毫秒，
// 原始碼 js/vendor/hanzi-writer.esm.js 的 animateStroke。整句算成每個字 msPerChar，但不比自然速度（speed 1）慢
export function writingPlan(charStrokeLengths, msPerChar) {
  const lengths = charStrokeLengths.flat();
  const chars = charStrokeLengths.length;
  const work = lengths.reduce((t, len) => t + (len + 600) / 3, 0);
  const gapsShare = 1 + (STROKE_GAP_RATIO * (lengths.length - chars)) / lengths.length;
  const speed = Math.max(1, (work * gapsShare) / (msPerChar * chars - CHAR_GAP_MS * (chars - 1)));
  return { speed, strokeGap: (STROKE_GAP_RATIO * work) / (lengths.length * speed), charGap: CHAR_GAP_MS };
}

// "write"：寫出來；"draw"：直接畫好（減少動畫）；"plain"：留原本的字
export function planTitle({ text, has, elapsed, reducedMotion }) {
  const chars = [...text];
  if (!chars.length || !chars.every(has) || elapsed > LATE_MS) return "plain";
  return reducedMotion ? "draw" : "write";
}

export async function loadStrokes(win, chars) {
  const found = new Map();
  await Promise.all(
    [...new Set(chars)].map(async (ch) => {
      try {
        const res = await win.fetch(strokeFile(ch));
        if (res.ok) found.set(ch, await res.json());
      } catch {
        // 讀不到：當作沒有這個字，planTitle 會留原本的字
      }
    })
  );
  return found;
}

// 都到了才回來：決定換字之後不用再等（B5，docs/tla/BrushSwap.tla）
export async function loadWriter(win, chars, importWriter = () => import("./vendor/hanzi-writer.esm.js")) {
  const [strokes, { default: HanziWriter }] = await Promise.all([loadStrokes(win, chars), importWriter()]);
  return { strokes, HanziWriter };
}

// 字藏了多久：看 CSS 保底那個動畫數到哪（B6）
export function hiddenFor(win, el) {
  const net = el.getAnimations?.()[0];
  return net ? (net.currentTime ?? 0) : win.performance.now();
}

export async function writeOneByOne(win, writers, charGap) {
  for (const writer of writers) {
    await writer.animateCharacter();
    await new Promise((done) => win.setTimeout(done, charGap));
  }
}
