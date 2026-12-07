// 內頁大標題一筆一筆寫出來（楷書）。規格 docs/spec-title-write.md、測試 test/title-write.test.mjs。
// 樣式（換好之前先藏著、2.5 秒保底）在 pages.css 的 <title-write> 那一段（四頁都有載 pages.css）。

export const LATE_MS = 2400; // 筆順檔超過這個時間才到就不換了（W6）：pages.css 的保底 2.5 秒會先顯示明體
const MS_PER_CHAR = 1800;
const CHAR_GAP_MS = 280;
const STROKE_GAP_RATIO = 0.25;

export const strokeFile = (ch) => `assets/strokes/${ch.codePointAt(0).toString(16)}.json`;

// 一筆的長度＝筆畫中線（medians）折線的長度，跟 Hanzi Writer 的 stroke.getLength() 一樣
export const medianLength = (points) => points.slice(1).reduce((t, [x, y], i) => t + Math.hypot(x - points[i][0], y - points[i][1]), 0);

// 每個字的筆畫長度 → 寫多快、筆跟筆停多久（W2）。Hanzi Writer 一筆的時間是 (長度 + 600) / (3 × speed) 毫秒，
// 原始碼 js/vendor/hanzi-writer.esm.js 的 animateStroke。整句算成每個字 MS_PER_CHAR，但不比自然速度（speed 1）慢
export function writingPlan(charStrokeLengths, msPerChar = MS_PER_CHAR) {
  const lengths = charStrokeLengths.flat();
  const chars = charStrokeLengths.length;
  const work = lengths.reduce((t, len) => t + (len + 600) / 3, 0);
  const gapsShare = 1 + (STROKE_GAP_RATIO * (lengths.length - chars)) / lengths.length;
  const speed = Math.max(1, (work * gapsShare) / (msPerChar * chars - CHAR_GAP_MS * (chars - 1)));
  return { speed, strokeGap: (STROKE_GAP_RATIO * work) / (lengths.length * speed), charGap: CHAR_GAP_MS };
}

// "write"：寫出來；"draw"：直接畫好（減少動畫）；"plain"：留原本的明體字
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
        // 讀不到：當作沒有這個字，planTitle 會留明體
      }
    })
  );
  return found;
}

function boxSize(h1, win) {
  const style = win.getComputedStyle(h1);
  const size = parseFloat(style.fontSize) * 1.08;
  return { size, gap: parseFloat(style.letterSpacing) || 0, color: style.color };
}

export async function writeOneByOne(win, writers, charGap) {
  for (const writer of writers) {
    await writer.animateCharacter();
    await new Promise((done) => win.setTimeout(done, charGap));
  }
}

async function writeTitle(win, h1) {
  const doc = win.document;
  const text = h1.textContent.trim();
  const strokes = await loadStrokes(win, [...text]);
  const reducedMotion = Boolean(win.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const plan = planTitle({ text, has: (ch) => strokes.has(ch), elapsed: win.performance.now(), reducedMotion });
  if (plan === "plain") return h1.classList.add("ready");

  const { default: HanziWriter } = await import("./vendor/hanzi-writer.esm.js");
  const { size, gap, color } = boxSize(h1, win);
  const pace = writingPlan([...text].map((ch) => strokes.get(ch).medians.map(medianLength)));
  h1.setAttribute("aria-label", text);
  h1.classList.add("written");
  h1.style.gap = `${gap}px`;
  h1.style.justifyContent = win.getComputedStyle(h1).textAlign === "center" ? "center" : "flex-start";
  h1.textContent = "";
  const writers = [...text].map((ch) => {
    const box = doc.createElement("span");
    box.setAttribute("aria-hidden", "true");
    box.className = "title-char";
    h1.append(box);
    return HanziWriter.create(box, ch, {
      width: size,
      height: size,
      padding: 0,
      showOutline: false,
      showCharacter: plan === "draw",
      strokeColor: color,
      strokeAnimationSpeed: pace.speed,
      delayBetweenStrokes: pace.strokeGap,
      strokeFadeDuration: 0,
      charDataLoader: (c, onLoad) => onLoad(strokes.get(c))
    });
  });
  h1.classList.add("ready");
  if (plan === "write") writeOneByOne(win, writers, pace.charGap);
  // 轉手機方向、字級跟著變：字也跟著變大變小
  win.addEventListener("resize", () => {
    const next = boxSize(h1, win);
    h1.style.gap = `${next.gap}px`;
    for (const w of writers) w.updateDimensions({ width: next.size, height: next.size, padding: 0 });
  });
}

export function startTitleWrite(win = globalThis) {
  const h1 = win.document?.querySelector("h1[data-write]");
  if (!h1) return;
  const text = h1.textContent;
  writeTitle(win, h1).catch(() => {
    if (!h1.textContent) h1.textContent = text; // 寫字工具壞了：放回原本的明體字
    h1.classList.remove("written");
    h1.classList.add("ready");
  });
}

if (globalThis.document) startTitleWrite();
