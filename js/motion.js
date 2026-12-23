// 內頁動畫 A「金線和浮現」：捲到才浮現、道場誌時間線跟著捲動畫。規格 docs/spec-motion-a.md、test/motion.test.mjs。
// 樣式在 brand.css 的 <motion-a> 那一段；這支只負責加 class、算線畫到哪。

export const REVEAL_TARGETS = [".content > section", ".origin-points > div", ".deity", ".rite", ".chronicle li", ".steward"];
const STAGGER_MS = 120;
const STAGGER_MAX = 3;
const LINE_AT = 0.7; // 畫面 70% 那條線：東西捲過這裡就算「捲到了」

export const staggerDelay = (index) => Math.min(index, STAGGER_MAX) * STAGGER_MS;

// 列表頂端在 LINE_AT 以下：0；整個列表都捲過那條線：1；中間照比例
export function chronicleProgress(rect, viewportHeight) {
  if (!(rect.height > 0)) return 1;
  const passed = viewportHeight * LINE_AT - rect.top;
  return Math.min(1, Math.max(0, passed / rect.height));
}

function revealOnScroll(doc, Observer) {
  const targets = [...new Set(REVEAL_TARGETS.flatMap((sel) => [...doc.querySelectorAll(sel)]))];
  const seen = new Observer(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("shown");
        seen.unobserve(e.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px" }
  );
  for (const el of targets) {
    const siblings = [...el.parentElement.children].filter((c) => targets.includes(c));
    el.style.setProperty("--delay", `${staggerDelay(siblings.indexOf(el))}ms`);
    el.classList.add("reveal");
    seen.observe(el);
  }
}

function drawChronicle(win, list) {
  const items = [...list.querySelectorAll("li")];
  let queued = false;
  const update = () => {
    queued = false;
    const box = list.getBoundingClientRect();
    const drawn = chronicleProgress(box, win.innerHeight);
    list.style.setProperty("--drawn", drawn.toFixed(4));
    const reach = box.top + drawn * box.height;
    for (const li of items) li.classList.toggle("lit", li.getBoundingClientRect().top + 12 <= reach);
  };
  const ask = () => {
    if (queued) return;
    queued = true;
    win.requestAnimationFrame(update);
  };
  win.addEventListener("scroll", ask, { passive: true });
  win.addEventListener("resize", ask);
  update();
}

export function startMotion(win = globalThis) {
  const doc = win.document;
  if (!doc || !win.IntersectionObserver) return;
  if (win.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  doc.documentElement.classList.add("motion");
  revealOnScroll(doc, win.IntersectionObserver);
  const list = doc.querySelector(".chronicle");
  if (list) drawChronicle(win, list);
}

if (globalThis.document) startMotion();
