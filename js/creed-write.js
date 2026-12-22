// 首頁的道場宗旨捲到看得見時，用筆順把淡字描深。規格 docs/spec-creed-write.md（C1–C8）、測試 test/creed-write.test.mjs。
import { loadWriter, medianLength, planTitle, writeOneByOne, writingPlan } from "./brush-write.js";

export const CREED_MS_PER_CHAR = 700;
const FADE_IN_MS = 1100; // js/home.js 往下滑的淡入時間：淡字出來了才開始寫
const GLYPH_EM = 1.08;

export const splitPhrase = (phrase) => [...phrase].map((text) => ({ text, han: /\p{Script=Han}/u.test(text) }));

export const offScreen = (rect, viewportHeight) => rect.top >= viewportHeight || rect.bottom <= 0;

const glyphSize = (win, creed) => parseFloat(win.getComputedStyle(creed).fontSize) * GLYPH_EM;

export const inOrder = (items) => items.map(({ writer, mark }) => writer ?? { animateCharacter: async () => mark.classList.add("inked") });

function layOut(doc, phrase) {
  const items = [];
  phrase.replaceChildren(
    ...splitPhrase(phrase.textContent).map(({ text, han }) => {
      const span = doc.createElement("span");
      span.className = han ? "brush" : "mark";
      if (!han) span.textContent = text;
      items.push(han ? { box: span, ch: text } : { mark: span });
      return span;
    })
  );
  return items;
}

function swapInBrush(win, creed, phrases, { strokes, HanziWriter, plan, pace }) {
  const style = win.getComputedStyle(creed);
  const colors = { strokeColor: style.color, outlineColor: style.getPropertyValue("--guide").trim() };
  const size = glyphSize(win, creed);
  creed.setAttribute("aria-label", phrases.map((p) => p.textContent).join(""));
  for (const line of creed.children) line.setAttribute("aria-hidden", "true");
  const items = phrases.flatMap((phrase) => layOut(win.document, phrase));
  for (const item of items.filter((i) => i.box)) {
    item.writer = HanziWriter.create(item.box, item.ch, {
      ...colors,
      width: size,
      height: size,
      padding: 0,
      showOutline: true,
      showCharacter: plan === "draw",
      strokeAnimationSpeed: pace.speed,
      delayBetweenStrokes: pace.strokeGap,
      strokeFadeDuration: 0,
      charDataLoader: (c, onLoad) => onLoad(strokes.get(c))
    });
  }
  if (plan === "draw") for (const { mark } of items) mark?.classList.add("inked");
  creed.classList.add("written");
  win.addEventListener("resize", () => {
    const next = glyphSize(win, creed);
    for (const { writer } of items) writer?.updateDimensions({ width: next, height: next, padding: 0 });
  });
  return inOrder(items);
}

function writeWhenSeen(win, creed, writers, pace) {
  const seen = new win.IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      win.setTimeout(() => writeOneByOne(win, writers, pace.charGap), FADE_IN_MS);
    },
    { threshold: 0.5 }
  );
  seen.observe(creed);
}

async function writeCreed(win, creed, phrases) {
  const chars = phrases.flatMap((p) => splitPhrase(p.textContent)).filter((c) => c.han).map((c) => c.text);
  const { strokes, HanziWriter } = await loadWriter(win, chars);
  const reducedMotion = Boolean(win.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const plan = planTitle({ text: chars.join(""), has: (ch) => strokes.has(ch), elapsed: 0, reducedMotion });
  if (plan === "plain" || !offScreen(creed.getBoundingClientRect(), win.innerHeight)) return;

  const pace = writingPlan(chars.map((ch) => strokes.get(ch).medians.map(medianLength)), CREED_MS_PER_CHAR);
  const writers = swapInBrush(win, creed, phrases, { strokes, HanziWriter, plan, pace });
  if (plan === "write") writeWhenSeen(win, creed, writers, pace);
}

export function startCreed(win = globalThis) {
  const creed = win.document?.querySelector(".creed");
  if (!creed || !win.IntersectionObserver) return;
  const phrases = [...creed.querySelectorAll(".phrase")];
  const texts = phrases.map((p) => p.textContent);
  writeCreed(win, creed, phrases).catch(() => {
    phrases.forEach((p, i) => {
      p.textContent = texts[i];
    });
    creed.classList.remove("written");
  });
}

if (globalThis.document) startCreed();
