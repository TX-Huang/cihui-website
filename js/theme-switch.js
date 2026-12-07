// 內頁日／夜主題，夜色像墨從按鈕暈開。規格 docs/spec-ink-theme.md、測試 test/ink-theme.test.mjs。
// 樣式 theme.css；一開始用哪個主題由 <head> 裡的 js/theme-early.js 決定（不閃）；
// 遮罩是一整排墨水暈開的格子 assets/ink-bleed.webp（tools/make_ink_bleed.py），做法照 Codrops「Transition Effect with CSS Masks」
const INK_SHEET = new URL("../assets/ink-bleed.webp", import.meta.url).href;
export const INK_FRAMES = 24;
export const INK_MS = 1800;
export const INK_EASING = `steps(${INK_FRAMES}, jump-none)`;

// 一格要放多大：格子的內切圓從按鈕 (x, y) 碰到 w × h 畫面最遠的角落
export function inkSquare(x, y, w, h) {
  return 2 * Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
}

// 一格對準按鈕，整排往左移，一次換一格
export function inkKeyframes(x, y, w, h) {
  const s = inkSquare(x, y, w, h);
  const size = `${s * INK_FRAMES}px ${s}px`;
  const left = x - s / 2;
  const top = y - s / 2;
  return {
    maskSize: [size, size],
    maskPosition: [`${left}px ${top}px`, `${left - (INK_FRAMES - 1) * s}px ${top}px`]
  };
}

function startThemeSwitch(win) {
  const doc = win.document;
  const root = doc.documentElement;
  const isNight = () => root.dataset.theme === "night";

  const apply = (theme) => {
    root.dataset.theme = theme;
    try {
      win.localStorage.setItem("cihui-theme", theme);
    } catch {
      // 無痕模式等存不了：這一頁照樣換，只是下次不記得
    }
  };

  const sheet = new win.Image();
  sheet.src = INK_SHEET;

  const button = doc.createElement("button");
  button.type = "button";
  button.className = "theme-toggle";
  const describe = () => {
    button.setAttribute("aria-label", isNight() ? "換成白天" : "換成夜晚");
    button.setAttribute("aria-pressed", String(isNight()));
  };

  async function toggle() {
    const next = isNight() ? "day" : "night";
    const reduced = win.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!doc.startViewTransition || reduced) return apply(next);
    const box = button.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    await sheet.decode().catch(() => {});
    root.classList.add("ink-switching");
    const change = doc.startViewTransition(() => apply(next));
    try {
      await change.ready;
      root.animate(inkKeyframes(x, y, win.innerWidth, win.innerHeight), {
        duration: INK_MS,
        easing: INK_EASING,
        fill: "both",
        pseudoElement: "::view-transition-new(root)"
      });
      await change.finished;
    } finally {
      root.classList.remove("ink-switching");
    }
  }

  describe();
  button.addEventListener("click", () => toggle().finally(describe));
  doc.body.append(button);
}

if (globalThis.document) startThemeSwitch(globalThis);
