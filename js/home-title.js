// 首頁大標題用楷書一筆一筆寫出來。規格 docs/spec-home-title-write.md、測試 test/home-title.test.mjs。
// 寫字的算法跟內頁標題共用 js/title-write.js；樣式（決定好之前先藏著、2.5 秒保底）在 home.css 的 <home-title> 那一段。
import { loadStrokes, medianLength, planTitle, writeOneByOne, writingPlan } from "./title-write.js";

export const HOME_MS_PER_CHAR = 1400;
export const HOME_START_MS = 800; // 跟 js/home.js 開場時間軸原本四個字淡入的時間一樣
export const PLAIN_DONE_MS = 2400; // home.css 照原字型淡入：最後一個字 1.64 秒開始、淡 1.6 秒

// 跟 js/home.js 說標題好了，下面的字可以出來（H8）
function announceDone(win, h1) {
  h1.classList.add("done");
  h1.dispatchEvent(new win.Event("title-done"));
}

function showPlain(win, h1) {
  h1.classList.remove("written");
  h1.classList.add("ready");
  win.setTimeout(() => announceDone(win, h1), PLAIN_DONE_MS);
}

function boxSize(h1, win) {
  return parseFloat(win.getComputedStyle(h1).fontSize) * 1.08;
}

async function writeHomeTitle(win, h1, boxes) {
  const chars = boxes.map((box) => box.textContent.trim());
  const strokes = await loadStrokes(win, chars);
  const reducedMotion = Boolean(win.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const plan = planTitle({ text: chars.join(""), has: (ch) => strokes.has(ch), elapsed: win.performance.now(), reducedMotion });
  if (plan === "plain") return showPlain(win, h1);

  const { default: HanziWriter } = await import("./vendor/hanzi-writer.esm.js");
  const size = boxSize(h1, win);
  const color = win.getComputedStyle(h1).color;
  const lengths = chars.map((ch) => strokes.get(ch).medians.map(medianLength));
  const pace = writingPlan(lengths, HOME_MS_PER_CHAR);
  const writers = boxes.map((box, i) => {
    box.textContent = "";
    return HanziWriter.create(box, chars[i], {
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
  h1.classList.add("written", "ready");
  // 轉手機方向、字級跟著變：字也跟著變大變小
  win.addEventListener("resize", () => {
    const next = boxSize(h1, win);
    for (const w of writers) w.updateDimensions({ width: next, height: next, padding: 0 });
  });
  if (plan === "write") {
    await new Promise((start) => win.setTimeout(start, Math.max(0, HOME_START_MS - win.performance.now())));
    await writeOneByOne(win, writers, pace.charGap);
  }
  announceDone(win, h1);
}

export function startHomeTitle(win = globalThis) {
  const h1 = win.document?.querySelector(".hero h1[data-brush]");
  if (!h1) return;
  const boxes = [...h1.querySelectorAll(".ch")];
  const texts = boxes.map((box) => box.textContent);
  writeHomeTitle(win, h1, boxes).catch(() => {
    boxes.forEach((box, i) => {
      box.textContent = texts[i]; // 寫字工具壞了：放回原本的字
    });
    showPlain(win, h1);
  });
}

if (globalThis.document) startHomeTitle();
