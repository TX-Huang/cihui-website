// 內頁日／夜主題，夜色像墨從按鈕暈開。規格 docs/spec-ink-theme.md、測試 test/ink-theme.test.mjs。
// 樣式 theme.css；一開始用哪個主題由 <head> 裡的 js/theme-early.js 決定（不閃）；遮罩圖 assets/ink-mask.png（tools/make_ink_mask.py）
const KEY = "cihui-theme";
const INK_MS = 1500;
export const INK_CORE = 0.4; // 遮罩圖實心墨跡的半徑 ≈ 圖寬的四成（make_ink_mask.py 的 0.80 × 一半）

// 墨跡要放多大，才會從 (x, y) 蓋到 w × h 畫面最遠的角落（N3）
export function inkSize(x, y, w, h) {
  return Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) / INK_CORE;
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
    const size = inkSize(x, y, win.innerWidth, win.innerHeight);
    root.classList.add("ink-switching");
    const change = doc.startViewTransition(() => apply(next));
    try {
      await change.ready;
      root.animate(
        {
          maskSize: ["0px 0px", `${size}px ${size}px`],
          maskPosition: [`${x}px ${y}px`, `${x - size / 2}px ${y - size / 2}px`]
        },
        { duration: INK_MS, easing: "cubic-bezier(0.33, 0, 0.15, 1)", pseudoElement: "::view-transition-new(root)" }
      );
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
