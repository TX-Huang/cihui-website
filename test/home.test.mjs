// 2026-12-06 使用者：首頁不要以前的動畫（山門、珠簾、神明），直接參考官網 tzuhuii.netlify.app 去做，
// 但要「有質感的小動畫」、按鈕像霧面玻璃。試看版 docs/previews/home-mock.html 使用者看過說「可以，照這個做」；
// 也說 Motion、GSAP 都要用：首屏開場用 GSAP 排時間軸，往下滑的淡入用 Motion。
//
// 規格：
// H1. 首頁的選單跟內頁一樣（慈惠道場、關於道場、法會活動、服務、相簿），字都標了 data-t（素材後台能改）。
// H2. 首屏：道場照片墊底、LOGO、「慈惠道場」一字一個 span（報讀軟體念整個詞）、兩句聖號、副標、兩顆按鈕；
//     主按鈕是毛玻璃（.btn-glass），連到下面那一段。
// H3. 往下：道場宗旨一段（H11）、三張卡片、六個入口（連到真的頁）、兩處母娘殿（地址＋地圖連結，開新分頁）。
// H4. GSAP、Motion 放在自己網站（vendor/），不從 CDN 載；授權寫在 vendor/README.md。
// H5. 沒開 JavaScript、或要求減少動態：全部內容直接看得到，不藏也不動。
// H6. 開場動畫不管怎樣 6 秒內一定把字全部秀出來（背景分頁、慢手機也一樣）。
// H7. 毛玻璃只在選單和主按鈕；有 -webkit- 前綴；不支援的瀏覽器改用實心半透明底；模糊不超過 12px；
//     要求減少透明的人改實心。
// H8. 動畫都慢、小：淡入位移不超過 16px、時間至少 0.8 秒；滑過只浮起 2–3px。（記憶：優雅不躁動）
// H9. 以前首頁的程式、樣式、圖都拿掉了，沒有東西還連到它們。
// H10. 大標題「慈惠道場」用使用者選的 4 號字體 Kaisei HarunoUmi 700（2026-12-06，docs/previews/title-fonts.html）：
//      Google Fonts 只下載這四個字（text=），缺字或載不到時退回原本的宋體；不讓瀏覽器自己加粗。
// H11. 2026-12-22 使用者：「以道為根，以矩為律，以丹為本；修心立德，人靈並進。」代替主頁的一些字：
//      放在首屏下面第一段的大字，換掉「信仰不止於仰望，更在於行走之間」；手機上一句一行，一句不會從中間斷開。
// H12. 2026-12-23 使用者：「邊界感這麼重是好的嗎？」選「A 光霧」：深色照片和米白之間慢慢化開，三個交界都一樣。
//      規格 docs/spec-home-melt.md（M1–M6）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { untag } from "./untag.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const exists = (p) => existsSync(new URL(`../${p}`, import.meta.url));
const html = () => untag(read("index.html"));
const raw = () => read("index.html");
const css = () => (exists("home.css") ? read("home.css") : "");
const js = () => (exists("js/home.js") ? read("js/home.js") : "");

test("H1. 選單跟內頁一樣，字可以在後台改", () => {
  const nav = html().match(/<nav class="pill[^"]*"[\s\S]*?<\/nav>/)?.[0] ?? "";
  const links = [...nav.matchAll(/<a[^>]*href="([^"]+)"[^>]*>(?:<img[^>]*>)?([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(links, [["index.html", "慈惠道場"], ["about.html", "關於道場"], ["events.html", "法會活動"], ["services.html", "服務"], ["gallery.html", "相簿"]]);
  const rawNav = raw().match(/<nav class="pill[^"]*"[\s\S]*?<\/nav>/)?.[0] ?? "";
  assert.equal((rawNav.match(/data-t="t\d+"/g) || []).length, 5, "五個選單字都標了 data-t");
});

test("H2. 首屏：照片、LOGO、一字一字的大標題、聖號、兩顆按鈕", () => {
  const hero = html().match(/<header class="hero"[\s\S]*?<\/header>/)?.[0] ?? "";
  assert.match(hero, /class="hero-bg"/);
  assert.match(css(), /\.hero-bg\s*\{[^}]*url\("assets\/brand-temple\.jpg"\)/, "道場照片墊底");
  assert.match(hero, /<img class="hero-logo"[^>]*src="assets\/brand-logo\.png"[^>]*alt="慈惠道場標誌"/);
  assert.match(hero, /<h1 aria-label="慈惠道場" data-brush>(?:<span class="ch" aria-hidden="true">.<\/span>){4}<\/h1>/, "一字一個 span，報讀軟體念 aria-label");
  assert.match(hero, /瑤池金闕存道氣/);
  assert.match(hero, /金母懿德憫群生/);
  assert.match(hero, /<a class="btn btn-glass glass" href="#root">/);
  assert.match(hero, /<a class="btn btn-solid" href="about\.html#deities">/);
});

test("H3. 下面幾段：宗旨、三張卡片、六個入口連到真的頁、兩處母娘殿", () => {
  const page = html();
  assert.match(page, /<section class="root-sec" id="root">/);
  assert.equal((page.match(/<article class="card"/g) || []).length, 3);
  const tiles = [...page.matchAll(/<a class="tile" href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(tiles, ["about.html", "about.html#deities", "events.html", "services.html", "gallery.html", "#places"]);
  for (const t of tiles) if (!t.startsWith("#")) assert.ok(exists(t.split("#")[0]), `${t} 存在`);
  const places = page.match(/<section id="places">[\s\S]*?<\/section>/)?.[0] ?? "";
  for (const addr of ["桃園市桃園區民生路878號", "台中市沙鹿區保成路120巷36-6號"]) {
    assert.ok(places.includes(addr), addr);
    assert.ok(places.includes(`href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(addr)}"`), `${addr} 地圖連結`);
  }
  assert.equal((places.match(/target="_blank" rel="noopener"/g) || []).length, 2, "地圖開新分頁");
});

test("H4. GSAP、Motion 放在自己網站，不從 CDN 載，授權有寫", () => {
  const page = raw();
  assert.match(page, /<script src="vendor\/gsap\.min\.js" defer><\/script>/);
  assert.match(page, /<script src="vendor\/motion\.min\.js" defer><\/script>/);
  assert.match(page, /<script src="js\/home\.js" defer><\/script>/);
  assert.doesNotMatch(page, /cdn\.jsdelivr|unpkg\.com|cdnjs/);
  assert.ok(exists("vendor/gsap.min.js") && exists("vendor/motion.min.js"));
  const readme = read("vendor/README.md");
  assert.match(readme, /GSAP 3\.\d+\.\d+/);
  assert.match(readme, /Motion \d+\.\d+\.\d+/);
  assert.match(readme, /MIT/);
  assert.match(read("vendor/motion-LICENSE.md"), /MIT/);
  assert.match(js(), /gsap\.timeline\(/, "首屏用 GSAP");
  assert.match(js(), /Motion\.inView\(/, "往下滑用 Motion");
});

test("H5. 沒有 JS 或減少動態：內容全部直接看得到", () => {
  const page = raw();
  // 只有「有 JS 而且沒要求減少動態」才加 js-motion，也才藏起來等動畫
  assert.match(page, /if \(!matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches\) document\.documentElement\.classList\.add\("js-motion"\)/);
  const sheet = css().replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of sheet.matchAll(/([^{}]+)\{[^}]*opacity:\s*0[;\s}]/g)) {
    for (const sel of m[1].split(",").map((s) => s.trim())) {
      if (sel.startsWith("@") || sel.includes("@keyframes") || /^\d+%$/.test(sel) || sel === "from") continue;
      assert.match(sel, /^\.js-motion /, `${sel}：藏起來只能在 .js-motion 底下`);
    }
  }
  assert.match(sheet, /@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*\.js-motion[^{]*\{\s*opacity:\s*1/);
  assert.match(js(), /prefers-reduced-motion: reduce/, "JS 也看減少動態");
});

// 2026-12-07 改 15 秒：標題寫完（6.4 秒）下面五樣才一拍一拍出來（7 秒），見 docs/spec-home-title-write.md H9
test("H6. 開場 15 秒內一定全部秀出來", () => {
  assert.match(js(), /setTimeout\(\(\) => \{\s*opening\.progress\(1\);\s*afterTitle\.progress\(1\);\s*\}, 15000\)/);
});

test("H7. 毛玻璃：只在選單和主按鈕、有前綴、有備案、模糊 ≤ 12px、減少透明改實心", () => {
  const sheet = css();
  const page = raw();
  const glassUsers = [...page.matchAll(/class="([^"]*\bglass\b[^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(glassUsers, ["pill glass", "btn btn-glass glass"], "只有選單和主按鈕");
  assert.match(sheet, /@supports \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\)/);
  assert.match(sheet, /-webkit-backdrop-filter: blur\(/);
  for (const m of sheet.matchAll(/blur\((\d+)px\)/g)) if (!/filter:\s*blur/.test(sheet.slice(m.index - 30, m.index))) assert.ok(Number(m[1]) <= 12, `blur ${m[1]}px`);
  assert.match(sheet, /@media \(prefers-reduced-transparency: reduce\)\s*\{[^}]*\.glass\s*\{[^}]*backdrop-filter:\s*none/);
});

test("H8. 動畫慢、小：位移 ≤ 16px、至少 0.8 秒；滑過只浮起 2–3px", () => {
  const code = js();
  for (const m of code.matchAll(/y: \[(\d+), 0\]/g)) assert.ok(Number(m[1]) <= 16, `位移 ${m[1]}`);
  for (const m of code.matchAll(/duration: ([\d.]+)/g)) assert.ok(Number(m[1]) >= 0.8, `duration ${m[1]}`);
  for (const m of css().matchAll(/translateY\(-(\d+)px\)/g)) assert.ok(Number(m[1]) <= 3, `浮起 ${m[1]}px`);
});

const OLD = ["style.css", "js/main.js", "js/gate.js", "js/light-curtain.js", "js/koi.js", "js/peach.js", "js/intro.js", "js/opening.js", "js/cloth.js", "js/layout.js", "js/chimes.js"];
test("H9. 以前首頁的程式拿掉了，沒有頁面還連到", () => {
  for (const f of OLD) assert.ok(!exists(f), `${f} 還在`);
  for (const f of ["index.html", "about.html", "events.html", "gallery.html", "services.html", "household.html"]) {
    const page = read(f);
    assert.doesNotMatch(page, /style\.css|js\/main\.js/, f);
    assert.doesNotMatch(page, /崇羲篆體/, `${f}：首頁沒有匾額了，不用再標匾額字型`);
  }
  assert.doesNotMatch(read("index.html"), /Yuji\+Boku|LXGW/, "首頁不載毛筆字、楷書");
});

test("H10. 大標題用 4 號字體 Kaisei HarunoUmi 700，只下載這四個字", () => {
  const page = raw();
  const want = `https://fonts.googleapis.com/css2?family=Kaisei+HarunoUmi:wght@700&text=${encodeURIComponent("慈惠道場")}&display=swap`;
  assert.ok(page.includes(`href="${want}"`), "載入 Kaisei HarunoUmi 700，只要這四個字");
  const h1 = css().match(/\.hero h1\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(h1, /font-family:\s*"Kaisei HarunoUmi",\s*var\(--serif\)/, "缺字退回宋體");
  assert.match(h1, /font-weight:\s*700/);
  assert.match(h1, /font-synthesis:\s*none/);
});

test("H11. 首屏下面第一段的大字是道場宗旨，一句不斷開，手機一句一行", () => {
  const sec = html().match(/<section class="root-sec"[\s\S]*?<\/section>/)?.[0] ?? "";
  const creed = sec.match(/<h2 class="creed">[\s\S]*?<\/h2>/)?.[0] ?? "";
  const phrases = [...creed.matchAll(/<span class="phrase">([^<]+)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(phrases, ["以道為根，", "以矩為律，", "以丹為本；", "修心立德，", "人靈並進。"]);
  assert.equal((creed.match(/class="line"/g) || []).length, 2, "電腦上兩行");
  assert.doesNotMatch(sec, /信仰不止於仰望|更在於行走之間|以母娘為根/);
  assert.match(css(), /\.creed \.phrase\s*\{[^}]*display:\s*inline-block/);
  assert.match(css(), /@media \(max-width: 560px\)\s*\{\s*\.creed \.phrase\s*\{\s*display:\s*block/);
});
const rule = (selector) => {
  const sheet = css().replace(/\r\n/g, "\n");
  const start = sheet.indexOf(`\n${selector} {`);
  return start < 0 ? "" : sheet.slice(start, sheet.indexOf("}", start));
};

test("H12. M1 第一屏一樣高，光霧接在第一屏下面", () => {
  const hero = html().match(/<header class="hero"[\s\S]*?<\/header>/)?.[0] ?? "";
  assert.match(hero, /<div class="hero-screen" id="heroScreen">\s*<div class="hero-inner">[\s\S]*<div class="scroll-hint"[^>]*>向下探索<\/div>\s*<\/div>\s*<\/header>/);
  assert.match(rule(".hero-screen"), /min-height: 100svh/);
  assert.match(rule(".hero"), /padding: 0 0 var\(--melt\)/);
});

test("H12. M2、M3 三個交界用同一組漸層：由透明到米白，濃度只增不減，中間是暖色不是灰", () => {
  const list = css().match(/--to-cream:([^;]+);/)?.[1] ?? "";
  const stops = [...list.matchAll(/rgba\((\d+), (\d+), (\d+), ([\d.]+)\) (\d+)%/g)].map((m) => m.slice(1).map(Number));
  assert.ok(stops.length >= 6, "分很多段才不會有線");
  assert.equal(stops[0][3], 0);
  assert.deepEqual(stops.at(-1).slice(0, 4), [253, 248, 238, 1], "最後就是頁面的米白 #fdf8ee");
  for (let i = 1; i < stops.length; i++) assert.ok(stops[i][3] > stops[i - 1][3] && stops[i][4] > stops[i - 1][4]);
  for (const [r, g, b] of stops) assert.ok(r > g && g > b, `${r},${g},${b} 偏暖`);
  assert.match(rule(".hero::before"), /linear-gradient\(to bottom, var\(--to-cream\)\)/);
  assert.match(rule(".gate-sec::after"), /linear-gradient\(to top, var\(--to-cream\)\) top[^,]*,\s*linear-gradient\(to bottom, var\(--to-cream\)\) bottom/);
});

test("H12. M4 選單在第一屏捲完時就換成深字，不等光霧捲完", () => {
  assert.match(js(), /getElementById\("heroScreen"\)/);
  assert.match(js(), /\.observe\(heroScreen\)/);
});

test("H12. M5 點「入道場」「聯繫我們」跳過去，標題不會被選單蓋住", () => {
  for (const sel of [".root-sec", "#places"]) assert.match(rule(sel), /scroll-margin-top: \d+px/, sel);
});
