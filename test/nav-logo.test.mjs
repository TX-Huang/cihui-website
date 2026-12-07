// 2026-12-07 使用者：「為什麼只有首頁有左邊這個符號，沒有統一？」→「全部統一加上」。
// N1. 每一頁上方選單的「慈惠道場」左邊都有小標誌（跟首頁同一張 assets/brand-logo.png）。
// N1b. 標誌的寬高直接寫在 img 上（17×26）：剛推上去、瀏覽器還拿舊的樣式檔時，也不會變成一張大圖。
// N2. 內頁的樣式：標誌 26px 高、跟字並排；手機很窄（560 寬以下）時藏起來，跟首頁 home.css 同一套規則。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const pages = readdirSync(root).filter((f) => f.endsWith(".html") && read(f).includes('class="brand"'));

test("N1. 每一頁選單的慈惠道場左邊都有標誌", () => {
  assert.ok(pages.length >= 13, pages.join(","));
  for (const f of pages) {
    const brand = read(f).match(/<a class="brand"[^>]*>[\s\S]*?<\/a>/)?.[0] ?? "";
    assert.match(brand, /^<a class="brand" href="index\.html"><img src="assets\/brand-logo\.png" alt="" width="17" height="26" \/><span[^>]*>慈惠道場<\/span><\/a>$/, f);
  }
});

test("N2. 內頁：標誌 26px 高、跟字並排；560 寬以下藏起來", () => {
  const css = read("pages.css");
  assert.match(css, /\.pill \.brand \{[^}]*display: flex;[^}]*align-items: center;/);
  assert.match(css, /\.pill \.brand img \{[^}]*height: 26px;[^}]*width: auto;/);
  assert.match(css, /@media \(max-width: 560px\) \{\s*\.pill \.brand img \{\s*display: none;/);
});
