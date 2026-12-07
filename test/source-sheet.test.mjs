// 11. 2026-12-04 使用者：資料改放在 Google 試算表「光明燈道親資料」（NAS 同步過去），給了新格式：
//     標題「uid（空白＝姓名）生 日 時辰 光明燈項目 生肖 祭改項目（空白＝遇九）地 址 金額」，uid 像 H00101 = 戶號 H001 + 第 01 個人。
//     使用者選了：金額欄決定大小（1A）；一個人兩盞燈 = 兩列、uid 一樣（2A）；管理頁按「從試算表讀入」才建立（3A）。
// 規格：
//   a. 讀得到 uid 欄：H00101 → uid H00101、戶號 H001（小寫也認）；uid 不是「H＋至少 5 個數字」→ 戶號就是那串字，匯入前擋下來。
//   b. 同一個 uid 的兩列 = 同一個人的兩盞燈；同名不同 uid = 兩個人。
//   c. 時辰只寫一個字：吉 → 吉時、巳 → 巳時；已經寫「巳時」不動；看不懂的（國）照原樣。
//   d. 大小照試算表「設定」的價錢猜（小燈價錢改 1800，1800 就是小燈）；管理頁預覽和金額提醒都用設定的價錢。
//   e. 試算表新動作 sourceRows（要密碼）：回傳系統以外的分頁（不含 登記、燈的名目、設定、家戶、家戶明細、異動紀錄）的顯示值。
//   f. 匯入時 uid 寫進「家戶明細」最後一欄「uid」。
//   g. 管理頁有「從試算表讀入」按鈕；試用模式也讀得到一份範例。
//   h. 2026-12-04 使用者：「選擇檔案可以拿掉了」——管理頁不再有選 Excel 檔，也不再載入讀 Excel 的工具。
//   i. 2026-12-04 使用者：「燈的名目就在光明燈項目那欄」「現在沒有要給信眾選項了，所以不需要給他們登記」「大燈固定3600 小燈固定1800」：
//      價錢寫死 3600／1800（網頁和試算表都是），「設定」不再有大燈價錢、小燈價錢（有也不看）；管理頁不再連到做登記連結的頁。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { untag } from "./untag.mjs";
import { readRows, guessBreaks, guessSizes, groupHouseholds, checkImport, householdTotal } from "../js/household.js";
import { createStore } from "../js/lamp-store.js";
import { loadScript } from "./fake-sheet.mjs";

const HEAD = ["uid", "", "生 日", "時辰", "光明燈項目", "生肖", "祭改項目", "", "地 址", "金額"];
const row = (uid, name, lamp, amount, hour = "巳", jigai = "") => [uid, name, "61.09.18", hour, lamp, "鼠", jigai, "", "高雄市1號", amount];

test("11a. uid 欄：H00101 → 戶號 H001；格式不對擋下來", () => {
  const { records, error } = readRows([HEAD, row("H00101", "林秋月", "家運昌隆", "3600"), row("h00203", "許月苓", "事業順利", "1800")]);
  assert.equal(error, null);
  assert.deepEqual(records.map((r) => [r.uid, r.hid, r.name]), [
    ["H00101", "H001", "林秋月"],
    ["H00203", "H002", "許月苓"]
  ]);
  const bad = readRows([HEAD, row("A12", "甲", "家運昌隆", "3600")]).records;
  const homes = groupHouseholds(bad, guessBreaks(bad), [["big"]]);
  assert.equal(checkImport(homes).error, "hid");
});

test("11b. 同一個 uid 兩列 = 一個人兩盞燈；同名不同 uid = 兩個人", () => {
  const { records } = readRows([
    HEAD,
    row("H00101", "林秋月", "家運昌隆", "3600"),
    row("H00101", "林秋月", "身體健康", "1800"),
    row("H00102", "林秋月", "元神光采", "1800")
  ]);
  const sizes = records.map((r) => guessSizes(r, {}, { big: 3600, small: 1800 }));
  const homes = groupHouseholds(records, guessBreaks(records), sizes);
  assert.equal(homes.length, 1);
  assert.deepEqual(homes[0].people.map((p) => [p.uid, p.lamps.length]), [
    ["H00101", 2],
    ["H00102", 1]
  ]);
});

test("11c. 時辰一個字補成「X時」，吉 → 吉時，看不懂的照原樣", () => {
  const hours = (list) => readRows([HEAD, ...list.map((h, i) => row(`H0010${i + 1}`, `人${i}`, "家運昌隆", "3600", h))]).records.map((r) => r.hour);
  assert.deepEqual(hours(["巳", "吉", "巳時", "國", "子"]), ["巳時", "吉時", "巳時", "國", "子時"]);
});

test("11d. 大小照設定的價錢猜；管理頁預覽、金額提醒都帶設定的價錢", () => {
  const { records } = readRows([HEAD, row("H00101", "甲", "身體健康", "1800")]);
  assert.deepEqual(guessSizes(records[0], {}, { big: 3600, small: 1800, jigai: 0 }), ["small"]);
  const homes = groupHouseholds(records, [true], [["small"]]);
  assert.equal(householdTotal(homes[0], { big: 3600, small: 1800, jigai: 0 }).total, 1800);
  const view = readFileSync(new URL("../js/lamp-admin-view.js", import.meta.url), "utf8");
  for (const m of view.matchAll(/(guessSizes|amountMismatch)\(([^()]*)\)/g)) assert.match(m[2], /sheetPrices/, `${m[0]} 要用設定的價錢`);
});

test("11e. sourceRows：要密碼；只回系統以外的分頁", () => {
  const gs = loadScript();
  const src = gs.book.insertSheet("工作表1");
  src.appendRow(HEAD);
  src.appendRow(row("H00101", "林秋月", "家運昌隆", "3600"));
  gs.post({ action: "listHouseholds", password: "pw" }); // 讓系統分頁先建好
  assert.deepEqual(gs.post({ action: "sourceRows", password: "nope" }), { ok: false, error: "password" });
  const out = gs.post({ action: "sourceRows", password: "pw" });
  assert.equal(out.ok, true);
  assert.deepEqual(out.sheets.map((s) => s.name), ["工作表1"]);
  assert.deepEqual(out.sheets[0].rows[1].slice(0, 2), ["H00101", "林秋月"]);
});

test("11f. 匯入時 uid 寫進家戶明細的最後一欄", () => {
  const gs = loadScript();
  const out = gs.post({
    action: "importHouseholds",
    password: "pw",
    households: [{ hid: "H001", name: "甲", address: "某地", people: [{ uid: "H00101", name: "甲", birth: "", hour: "", zodiac: "", address: "某地", lamps: [{ name: "家運昌隆", size: "big" }], jigai: ["太歲"] }] }]
  });
  assert.equal(out.ok, true);
  const lines = gs.sheets.get("家戶明細");
  const header = lines.rows[0];
  assert.equal(header.at(-1), "uid");
  assert.deepEqual(lines.rows.slice(1).map((r) => r[header.length - 1]), ["H00101"], "一盞燈一列（2026-12-07 起不寫祭改，docs/spec-jigai.md J4）");
});

test("11g. 管理頁有「從試算表讀入」；試用模式讀得到範例", async () => {
  const html = readFileSync(new URL("../lamp-admin.html", import.meta.url), "utf8");
  assert.match(html, /<button[^>]*id="sheetImport"[^>]*>從試算表讀入<\/button>/);
  const view = readFileSync(new URL("../js/lamp-admin-view.js", import.meta.url), "utf8");
  assert.match(view, /\$\("sheetImport"\)\.addEventListener\("click"/);
  const demo = createStore({ url: "", storage: null });
  assert.deepEqual(await demo.sourceRows("nope"), { ok: false, error: "password" });
  const out = await demo.sourceRows("1234");
  const { records, error } = readRows(out.sheets[0].rows);
  assert.equal(error, null);
  assert.ok(records.every((r) => /^H\d{3}$/.test(r.hid)));
  const live = createStore({ url: "https://example.test/exec", fetchFn: async (_u, init) => ({ json: async () => JSON.parse(init.body) }) });
  assert.deepEqual(await live.sourceRows("pw"), { action: "sourceRows", password: "pw" });
});

test("11h. 管理頁沒有選 Excel 檔，也不載入讀 Excel 的工具", () => {
  const html = readFileSync(new URL("../lamp-admin.html", import.meta.url), "utf8");
  const view = readFileSync(new URL("../js/lamp-admin-view.js", import.meta.url), "utf8");
  assert.doesNotMatch(html, /type="file"|excelFile/);
  assert.doesNotMatch(view, /excelFile|xlsx|XLSX/);
});

test("11i. 大燈固定 3600、小燈固定 1200（13a 改）：網頁和試算表一樣，設定裡的價錢不看", async () => {
  const { DEFAULT_PRICES } = await import("../js/household.js");
  assert.deepEqual([DEFAULT_PRICES.big, DEFAULT_PRICES.small], [3600, 1200]);
  const gs = loadScript();
  gs.sheets.get("設定").appendRow(["小燈價錢", "1800"]);
  const out = gs.post({ action: "listHouseholds", password: "pw" });
  assert.deepEqual([out.prices.big, out.prices.small], [3600, 1200]);
  const names = gs.sheets.get("設定").rows.map((r) => r[0]);
  assert.ok(!names.includes("大燈價錢"), "不再自動補大燈價錢");
  const made = gs.post({ action: "importHouseholds", password: "pw", households: [{ hid: "H001", name: "甲", address: "", people: [{ name: "甲", lamps: [{ name: "家運昌隆", size: "big" }, { name: "身體健康", size: "small" }], jigai: [] }] }] });
  assert.equal(gs.post({ action: "listHouseholds", password: "pw" }).households.find((h) => h.id === made.made[0].id).total, 4800);
  const html = readFileSync(new URL("../lamp-admin.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /lamp-link\.html/, "管理頁不再連到做登記連結的頁");
});

// 13. 2026-12-05 使用者給了試算表新格式：祭改項目後面多一個沒標題的欄（地址從 I 欄到 J 欄）、uid 7 位數（H132501）、
//     小燈金額寫 1200；使用者：「改成 1200」。祭改項目欄有些格子是公式錯誤「#VALUE!」。
// 規格：
//   a. 小燈 1200：新格式的表讀得進來，1200 猜成小燈、3600 大燈，匯入前檢查不擋；管理頁說明寫 1200。
//   b. 試算表公式錯誤（#VALUE!、#REF!、#N/A…）當空白：不會變成祭改項目、地址或名字。
test("13a. 新格式：多一個空欄、7 位數 uid、小燈 1200 讀得進來", async () => {
  const { DEFAULT_PRICES } = await import("../js/household.js");
  const head = ["uid", "", "生 日", "時辰", "光明燈項目", "生肖", "祭改項目", "", "", "地 址", "金額"];
  const line = (uid, name, lamp, amount, jigai = "") => [uid, name, "", "", lamp, "羊", jigai, "太歲當頭 安太歲", "49歲", "彰化縣1號", amount];
  const { records, error } = readRows([head, line("H132501", "某某公司", "生意興隆", "3600"), line("H132502", "甲", "元神光采", "1200", "羊逢九")]);
  assert.equal(error, null);
  assert.deepEqual(records.map((r) => [r.uid, r.hid, r.address, "jigai" in r]), [
    ["H132501", "H1325", "彰化縣1號", false],
    ["H132502", "H1325", "彰化縣1號", false]
  ]);
  const sizes = records.map((r) => guessSizes(r, {}, DEFAULT_PRICES));
  assert.deepEqual(sizes, [["big"], ["small"]]);
  const homes = groupHouseholds(records, guessBreaks(records), sizes);
  assert.equal(checkImport(homes).error, null);
  assert.equal(householdTotal(homes[0], DEFAULT_PRICES).total, 4800);
  const html = readFileSync(new URL("../lamp-admin.html", import.meta.url), "utf8");
  assert.match(html, /金額 3600 是大燈、1200 是小燈/);
});

// 13c. 2026-12-05 使用者看信眾頁：「生日、生肖等等的要跳行，連在一起太亂」→ 生日（含時辰）、生肖、地址各一行。
test("13c. 信眾頁：生日、生肖、地址各一行", () => {
  const view = readFileSync(new URL("../js/household-view.js", import.meta.url), "utf8");
  assert.doesNotMatch(view, /facts\.join\(/, "不再接成一行");
  assert.match(view, /facts\.map\(\(f\) => el\("span", \{ className: "hh-fact" \}, f\)\)/);
  const css = readFileSync(new URL("../pages.css", import.meta.url), "utf8");
  assert.match(css, /\.hh-fact\s*\{[^}]*display:\s*block/);
});

// 13d. 2026-12-05 使用者：「我傳給人家的網址，我希望複製出來的是短網址」，選了「網站內縮短」（不用外面的縮網址服務：
//      連結本身就能看到一家人的生日地址，不交給別的公司）。
//   - 複製、LINE、「看」用的連結：網站的 h/#短編號。試算表的編號（20 個 0-9a-f）換成 14 個英數字（一樣的編號、一樣難猜，只是寫法短）；
//     不是這種格式的編號照原樣。
//   - h/ 那頁把短編號換回原本的編號，轉到 household.html#h=原編號（?demo=1 跟著帶）；舊的 household.html#h=… 連結照樣能用。
//   - h/ 那頁的標題、說明（LINE 貼連結時下面的小字）跟 household.html 一樣，也不給搜尋引擎收錄。
test("13d. 短連結：h/#14 個字，轉回原本的信眾頁", async () => {
  const { householdLink, shortLinkTarget } = await import("../js/household.js");
  const admin = "https://x.github.io/site/lamp-admin.html";
  const id = "18422c03b3b1404ba916";
  // 2026-12-05 使用者：LINE 一直顯示舊的預覽（LINE 照網址記住預覽、不看 # 後面，清快取的 Page Poker 已經關了）
  //   → 網址加 ?v=2：LINE 當成新網址重抓。以後改預覽就把 v 加一。舊的 h/#… 和 household.html#h=… 照樣能用。
  const url = householdLink(admin, id);
  assert.match(url, /^https:\/\/x\.github\.io\/site\/h\/\?v=2#[0-9A-Za-z]{14}$/);
  assert.ok(url.length <= `https://x.github.io/site/household.html#h=${id}`.length - 16, url);
  assert.equal(shortLinkTarget(url), `https://x.github.io/site/household.html#h=${id}`);
  const demo = householdLink(admin, id, true);
  assert.match(demo, /^https:\/\/x\.github\.io\/site\/h\/\?v=2&demo=1#[0-9A-Za-z]{14}$/);
  assert.equal(shortLinkTarget(demo), `https://x.github.io/site/household.html?demo=1#h=${id}`);
  assert.equal(shortLinkTarget(url.replace("?v=2", "")), `https://x.github.io/site/household.html#h=${id}`, "舊的短網址照用");
  const adminView = readFileSync(new URL("../js/lamp-admin-view.js", import.meta.url), "utf8");
  assert.match(adminView, /householdLink\(location\.href, h\.id, location\.search\.includes\("demo=1"\)\)/);
  const ids = ["00000000000000000000", "ffffffffffffffffffff", "0000000000000000000a"];
  for (let i = 0; i < 200; i++) ids.push(Array.from({ length: 20 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join(""));
  for (const x of ids) assert.equal(shortLinkTarget(householdLink(admin, x)), `https://x.github.io/site/household.html#h=${x}`, x);
  assert.equal(householdLink(admin, "abcDEF1234567890"), "https://x.github.io/site/h/?v=2#abcDEF1234567890", "別的編號照原樣");
  assert.equal(shortLinkTarget("https://x.github.io/site/h/#abcDEF1234567890"), "https://x.github.io/site/household.html#h=abcDEF1234567890");
  const page = readFileSync(new URL("../h/index.html", import.meta.url), "utf8");
  const full = readFileSync(new URL("../household.html", import.meta.url), "utf8");
  const meta = (html, re) => html.match(re)?.[1];
  for (const re of [/<title>([^<]*)<\/title>/, /<meta name="description" content="([^"]*)"/]) assert.equal(meta(page, re), meta(full, re), String(re));
  assert.match(page, /<meta name="robots" content="noindex"/);
  assert.match(page, /import \{ shortLinkTarget \} from "\.\.\/js\/household\.js\?v=\w+"/, "帶版本：瀏覽器存著舊版也拿新的");
  assert.match(page, /location\.replace\(shortLinkTarget\(location\.href\)\)/);
});

// 13e. 2026-12-05 使用者：「有辦法改變我貼出去連結時，顯示的圖片和文字嗎?」選了用網站現有的圖。
//   - household.html 和 h/ 都有 og:title、og:description、og:image（LINE、FB 貼連結時讀這幾個），兩頁一樣。
//   - 圖：assets/og-muniang.jpg（使用者給的母娘側面圖裁成 1200×630），網址要寫完整的 https://tx-huang.github.io/cihui-website/…，
//     檔案小於 300KB（LINE 抓得到）。
test("13e. 貼連結的預覽：標題、小字、圖", () => {
  const image = "https://tx-huang.github.io/cihui-website/assets/og-muniang.jpg";
  const og = (html, key) => Object.fromEntries([...html.matchAll(/<meta property="og:([\w:]+)" content="([^"]*)"/g)].map((m) => [m[1], m[2]]))[key];
  const pages = ["../household.html", "../h/index.html"].map((p) => readFileSync(new URL(p, import.meta.url), "utf8"));
  // 2026-12-05 使用者看了 LINE 的預覽：「紅色框內的小字全部拿掉」「粗體字全部改為"光明燈續點通知"就好了」
  //   → 標題（og:title 和 <title>）都是「光明燈續點通知」；沒有 og:description、也沒有 description；
  //     h/ 頁面上沒有字（不然 LINE 會拿頁面上的字當小字）。
  for (const html of pages) {
    assert.equal(og(html, "image"), image);
    assert.equal(og(html, "title"), "光明燈續點通知");
    assert.equal(html.match(/<title>([^<]*)<\/title>/)?.[1], "光明燈續點通知");
    assert.doesNotMatch(html, /og:description|name="description"/);
    assert.equal(og(html, "type"), "website");
  }
  assert.equal(pages[1].match(/<body>([\s\S]*)<\/body>/)?.[1].replace(/<[^>]*>/g, "").trim(), "", "h/ 頁面上沒有字");
  const size = statSync(new URL("../assets/og-muniang.jpg", import.meta.url)).size;
  assert.ok(size > 10_000 && size < 300_000, `${size} bytes`);
});

// 13f. 2026-12-05 使用者：LINE 按鈕的問候訊息改成指定的文字（兩段，中間空一行），最後一行是短網址；不再寫戶名。
//      預覽圖換成使用者給的「母娘側面.png」（裁成 1200×630 存成 assets/og-muniang.jpg）。
test("13f. LINE 問候訊息：使用者指定的文字，最後是短網址", async () => {
  const { lineShare } = await import("../js/household.js");
  const url = "https://x.github.io/site/h/#0ZVTlSmQZAX0QI";
  // 2026-12-05 使用者再改文字（兩行，中間不空行）
  const text = "新年度光明燈將以續點方式延續道場對慈惠家人的祈福護佑。\n母娘依您家因緣所需，指示點燈項目。若無問題，我們將照此辦理囉～";
  // 使用者截圖：訊息最後多一行「https://tx-huang.github.io/」。查過：line.me/R/msg/text/ 在電腦上會轉到
  // social-plugins.line.me/lineit/share?url=<來源網址>&text=…，LINE 把 url 接在訊息後面（來源網址只有網域）；
  // 不送來源網址時 url 是空的，就進不了聊天室（使用者：「現在好像沒辦法點進聊天室了」）。
  // → 直接連到分享頁，url 放這一戶的短網址：訊息 = 文字 + 短網址，只出現一次。
  const share = new URL(lineShare(url));
  assert.equal(share.origin + share.pathname, "https://social-plugins.line.me/lineit/share");
  assert.equal(share.searchParams.get("url"), url);
  assert.equal(share.searchParams.get("text"), text);
  const view = readFileSync(new URL("../js/lamp-admin-view.js", import.meta.url), "utf8");
  assert.match(view, /href: lineShare\(url\), target: "_blank", rel: "noopener" \}/);
});

// 13g. 2026-12-05 使用者：信眾頁「步驟一 核對資料」上面那塊空白放這段文字（跟 LINE 問候一樣的兩行）。
//      放在步驟一裡、標題前面：讀到資料才出現（讀不到、連結停用時不出現）。
test("13g. 信眾頁：步驟一上面放續點的說明", () => {
  const html = untag(readFileSync(new URL("../household.html", import.meta.url), "utf8"));
  const step = html.match(/<section id="checkStep" hidden>\s*([\s\S]*?)<h2>步驟一/)?.[1] ?? "";
  assert.match(step, /<p class="hh-intro">新年度光明燈將以續點方式延續道場對慈惠家人的祈福護佑。<br \/>\s*母娘依您家因緣所需，指示點燈項目。若無問題，我們將照此辦理囉～<\/p>/);
});

// 13h. 2026-12-05 使用者截圖：標題和說明之間空太大。來源：讀完後空的「讀取中」那行還佔高度，加上 section 預設上方 56px。
test("13h. 信眾頁：讀完後空的訊息不佔位，步驟一上方不留大空白", () => {
  const css = readFileSync(new URL("../pages.css", import.meta.url), "utf8");
  assert.match(css, /#loadMsg:empty\s*\{\s*display:\s*none;?\s*\}/);
  assert.match(css, /#checkStep\s*\{\s*margin-top:\s*(\d+)px;?\s*\}/);
  assert.ok(Number(css.match(/#checkStep\s*\{\s*margin-top:\s*(\d+)px/)[1]) <= 24);
});

test("13b. 試算表公式錯誤當空白", () => {
  const errors = ["#VALUE!", "#REF!", "#N/A", "#DIV/0!", "#NAME?", "#NUM!", "#NULL!", "#ERROR!"];
  const { records } = readRows([HEAD, ...errors.map((e, i) => row(`H0010${i}`, `人${i}`, "家運昌隆", "3600", "巳", e))]);
  assert.equal(records.length, errors.length);
  assert.ok(records.every((r) => !("jigai" in r)), "祭改欄不讀（docs/spec-jigai.md J1）");
  const named = readRows([HEAD, row("H00101", "甲", "家運昌隆", "3600"), row("H00101", "#VALUE!", "身體健康", "1200")]).records;
  assert.equal(named[1].name, "甲", "名字是錯誤：當作空白，跟上一列同一個人");
});

// 11j. 2026-12-04 使用者：「名單很長的話，這個按鈕要滑到最下面才能點」「建立後，我也希望他直接跳到各戶連結與付款那邊」
//   - 預覽出現時，「建立各戶的登記資料」黏在畫面底部（position: sticky; bottom: 0），名單多長都看得到；錯誤訊息跟著按鈕。
//   - 建立成功：畫面捲到「各戶連結與付款」標題（不被上面的選單蓋住），鍵盤焦點也到那裡；
//     系統設定「減少動態」就直接跳、不滑（使用者：動畫要優雅不躁動）。
test("11j. 建立按鈕黏在畫面底部；建立後捲到各戶連結與付款", () => {
  const html = readFileSync(new URL("../lamp-admin.html", import.meta.url), "utf8");
  const css = readFileSync(new URL("../pages.css", import.meta.url), "utf8");
  const view = readFileSync(new URL("../js/lamp-admin-view.js", import.meta.url), "utf8");
  const bar = html.match(/<div class="hh-actions">[\s\S]*?<\/div>/)?.[0] ?? "";
  assert.match(bar, /id="createMsg"/);
  assert.match(bar, /id="createBtn"/);
  const rule = css.match(/\.hh-actions\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(rule, /position:\s*sticky/);
  assert.match(rule, /bottom:\s*0/);
  assert.match(html, /<h2 id="listTitle" tabindex="-1">各戶連結與付款<\/h2>/);
  assert.match(css, /#listTitle\s*\{[^}]*scroll-margin-top/);
  const create = view.match(/async function createHomes[\s\S]*?\n}/)?.[0] ?? "";
  assert.match(create, /showList\(\)/, "建立成功後捲過去");
  const show = view.match(/function showList[\s\S]*?\n}/)?.[0] ?? "";
  assert.match(show, /prefers-reduced-motion/);
  assert.match(show, /scrollIntoView\(/);
  assert.match(show, /focus\(\{ preventScroll: true \}\)/);
});

// 11k. 2026-12-04 使用者：「從管理頁面去看信眾頁面時，沒按鈕回去管理頁面」「使用動線你需要檢查一下」
//   - 信眾頁：這個分頁登入過管理頁（記住的密碼還在）才出現「樞理預覽」條和「← 回管理頁」；信眾自己打開看不到。
//   - 回管理頁的網址：同一個資料夾的 lamp-admin.html#list，練習模式（?demo=1）也帶著。
//   - 管理頁網址有 #list：自動登入後捲到「各戶連結與付款」。
//   - 樞理預覽時，「資料正確，我同意」和「我已轉帳」不能按（不然樞理會幫信眾同意、回報）；練習模式照常能按。
test("11k. 信眾頁：樞理才看得到回管理頁；預覽時不能替信眾按", async () => {
  const { adminBackLink } = await import("../js/household.js");
  assert.equal(adminBackLink("https://x.test/cihui/household.html#h=abc"), "https://x.test/cihui/lamp-admin.html#list");
  assert.equal(adminBackLink("https://x.test/cihui/household.html?demo=1#h=abc"), "https://x.test/cihui/lamp-admin.html?demo=1#list");
  const html = readFileSync(new URL("../household.html", import.meta.url), "utf8");
  assert.match(html, /<p class="hh-admin-bar" id="adminBar" hidden>[\s\S]*?<a id="adminBack"[^>]*>← 回管理頁<\/a>[\s\S]*?<\/p>/);
  const view = readFileSync(new URL("../js/household-view.js", import.meta.url), "utf8");
  assert.match(view, /recallPassword\(sessionStore\(\)\)/, "只看這個分頁記住的密碼");
  assert.match(view, /\$\("confirmBtn"\)\.disabled = previewing/);
  assert.match(view, /\$\("reportBtn"\)\.disabled = !ready \|\| previewing/);
  const admin = readFileSync(new URL("../js/lamp-admin-view.js", import.meta.url), "utf8");
  assert.match(admin, /location\.hash !== "#list"/);
  assert.match(admin, /addEventListener\("load", showList, \{ once: true \}\)/, "頁面載完才捲，不然會被拉回最上面");
});

// 12. 2026-12-04 使用者：「讀密碼和讀各戶連結與付款的速度都很慢」，選了做法 A。
//     量過：試算表每來回一次約 1～2.5 秒；登入時排隊問了三次（密碼 → 燈的名目 → 各戶）。
//     業界：Google 的 Apps Script 建議「少呼叫、一次拿多一點、常用的先存起來」
//     （https://developers.google.com/apps-script/guides/support/best-practices）。
// 規格：
//   a. 試算表 listHouseholds 順便回燈的名目（catalog: { big, small }），而且不去檢查「狀態」欄的下拉選單（那是寫的時候才做）。
//   b. 試用模式的 listHouseholds 也回 catalog 和 prices。
//   c. 管理頁記住上次的各戶列表到分頁關掉為止（跟密碼一樣放 sessionStorage）；登出一起清掉。
//   d. 管理頁登入只問試算表一次（listHouseholds 同時檢查密碼）；這個分頁記得上次的列表就先秀出來，再在背景拿最新的；
//      從試算表讀入時，讀來源和讀各戶同時問。
test("12a. 試算表：列各戶順便給燈的名目、不檢查下拉選單", () => {
  const { post, book } = loadScript();
  book.insertSheet("燈的名目").appendRow(["大燈", "小燈"]);
  book.getSheetByName("燈的名目").appendRow(["家運昌隆", "身體健康"]);
  const homes = book.insertSheet("家戶");
  const range = homes.getRange.bind(homes);
  homes.getRange = (...a) => ({ ...range(...a), getDataValidation: () => { throw new Error("列表時檢查了下拉選單"); } });
  const out = post({ action: "listHouseholds", password: "pw" });
  assert.equal(out.ok, true, out.error);
  assert.deepEqual(out.catalog, { big: ["家運昌隆"], small: ["身體健康"] });
  assert.equal(post({ action: "listHouseholds", password: "錯" }).error, "password");
});

test("12b. 試用模式：列各戶也給燈的名目和價錢", async () => {
  const store = createStore({ url: "", storage: null });
  const out = await store.listHouseholds("1234");
  assert.equal(out.ok, true);
  assert.ok(out.catalog.big.length > 0);
  assert.equal(out.prices.big, 3600);
});

test("12c. 記住上次的各戶列表，登出一起清掉", async () => {
  const { rememberPassword, rememberList, recallList, forgetPassword } = await import("../js/admin-session.js");
  const box = new Map();
  const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
  assert.equal(recallList(storage), null);
  rememberPassword(storage, "pw");
  rememberList(storage, { households: [{ id: "abc" }], prices: { big: 3600 }, catalog: { big: [], small: [] } });
  assert.deepEqual(recallList(storage).households, [{ id: "abc" }]);
  storage.setItem("cihui-lamp-admin-list", "{壞掉");
  assert.equal(recallList(storage), null, "壞掉的當作沒有");
  rememberList(storage, { households: [] });
  forgetPassword(storage);
  assert.equal(box.size, 0);
  assert.equal(recallList(null), null);
});

test("12d. 管理頁：登入只問一次、先秀上次的、讀入時同時問", () => {
  const view = readFileSync(new URL("../js/lamp-admin-view.js", import.meta.url), "utf8");
  const login = view.match(/async function login[\s\S]*?\n}/)?.[0] ?? "";
  assert.doesNotMatch(login, /checkPassword|await store\.loadCatalog/, "登入不再另外問密碼、名目");
  assert.match(login, /askList\(typed\)/);
  assert.match(login, /recallList\(session\)/, "先秀上次的列表");
  const pick = view.match(/async function pickSheet[\s\S]*?\n}/)?.[0] ?? "";
  assert.match(pick, /Promise\.all\(\[store\.sourceRows\(password\), loadList\(\)\]\)/);
  const apply = view.match(/function applyList[\s\S]*?\n}/)?.[0] ?? "";
  assert.match(apply, /rememberList\(session, out\)/);
  assert.match(view.match(/async function loadList[\s\S]*?\n}/)?.[0] ?? "", /applyList\(out\)/);
});
// 12e. 2026-12-04 使用者要照 CLAUDE.md 4b 跑 TLA+：先秀上次的、背景再拿，加上按鈕後重讀，回答可能亂序回來。
//      承諾：只畫最後一次問的回答，舊的回答晚到也不蓋掉新的（模型 docs/tla/AdminList.tla，舊版 AdminList-buggy.cfg 找得到反例）。
test("12e. 各戶列表：只收最後一次問的回答", async () => {
  const { latestOnly } = await import("../js/household.js");
  const gates = [];
  const ask = latestOnly((n) => new Promise((done) => gates.push(() => done({ ok: true, n }))));
  const first = ask(1);
  const second = ask(2);
  gates[1]();
  assert.deepEqual(await second, { ok: true, n: 2 });
  gates[0]();
  assert.equal(await first, null, "舊的晚到：不要");
  const bad = latestOnly(async () => {
    throw new Error("網路");
  });
  await assert.rejects(bad(), /網路/, "最新的出錯照樣丟出去");
  const fails = [];
  const flaky = latestOnly((n) => new Promise((done, fail) => fails.push([() => done(n), () => fail(new Error("網路"))])));
  const old = flaky(1);
  const fresh = flaky(2);
  fails[1][0]();
  fails[0][1]();
  assert.equal(await old, null, "舊的出錯：不要（不然會顯示連不上）");
  assert.equal(await fresh, 2);
  const view = readFileSync(new URL("../js/lamp-admin-view.js", import.meta.url), "utf8");
  assert.match(view, /const askList = latestOnly\(\(pw\) => store\.listHouseholds\(pw\)\)/);
  assert.doesNotMatch(view, /await store\.listHouseholds/, "列表都經過 askList");
});