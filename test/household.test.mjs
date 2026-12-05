// 光明燈「一戶一個連結」（lamp-admin.html、household.html）。計算在 js/household.js。
// 2026-11-26 使用者：
//   「Excel 匯入信眾與家戶資料 → 系統自動建立各戶登記資料 → 產生專屬登記與付款連結
//    （須網頁註記，使用信用卡將自動於金流網頁上 +2.8% 手續費；轉帳可直接點擊即可複製匯款帳號）
//    → 信眾核對資料是否正確，點選確認即為同意 → 選擇支付方式並付款 → 核對款項並更新登記狀態」
//   價錢：大燈 3600、小燈 1200（原本說 1800，看到實際資料後確認是 1200）；2026-12-04 改成固定 1800，2026-12-05 改回 1200（test/source-sheet.test.mjs 11i、13a）。戶號用 H001（第 6 點）。一戶一個連結。先做轉帳，綠界之後接。祭改「也要做，但不是這次，功能可以先做好」。
//   Excel：標題「（空白）生日 時辰 光明燈項目 生肖 祭改項目 地址 收費日 金額 總計」；一盞燈一列；
//   「每列都寫地址，同地址就是一家，甚至有的地址不一樣，只有順序排在一起」。
//
// 規格：
// 1. 匯入：找有「地址」或「光明燈」的標題列；名字那欄沒標題就當第一欄；名字空白的列 = 上一個人的下一盞燈。
// 2. 分戶先猜：地址換了（不算空白、臺/台）就是下一戶；同一個人的燈不會被分開。樞理在畫面上「併到上一戶」「從這裡分開」。
// 3. 大燈小燈：名目裡有就照名目；沒有就看 Excel 金額（3600 大、1200 小）；都不知道要樞理選，沒選完不能建立。
// 4. 錢：光明燈照大小；祭改沒設價錢 = 另計（不算進去）。信用卡金額 = 應付 × 1.028 四捨五入。試算表那邊重算，不信網頁送的。
// 5. 連結 household.html#h=編號（隨機 20 字）；信眾頁：待確認 →「資料正確，我同意」→ 已確認：轉帳（點帳號複製、填末五碼）
//    / 信用卡（寫著加 2.8%，綠界還沒接：即將開放）→ 已回報付款 → 樞理按「已收到款項」→ 已付款。
// 9. 2026-11-29 使用者：「做 B，加更新這一戶的功能」——第二次匯入的 Excel 裡有已經建過的戶號：
//    a. 預覽每一戶標：「新的一戶」、「更新：原本 NT$X → NT$Y」、「還沒對帳，不能改，這次跳過」（對照管理頁讀到的各戶；第 10 點改過）。
//    b. 按下去：新的建立、能更新的蓋掉（明細換新、人數金額重算、戶名地址換新）；連結（編號）不變。
//    c. 已確認的戶被更新：改回「待確認」、確認時間清掉（信眾要再看一次、再按同意）。
//    d. 信眾回報轉帳、還沒對帳的不改：試算表也擋（不信網頁），回報跳過了哪些戶號。（已付款的照第 10 點補差額或退款）
//    e. 全部都要跳過（沒有新的、也沒有能更新的）：說「沒有要建立或更新的戶」，不送。
//    f. 沒有戶號的 Excel：照舊只能新建（對不上舊的）。
//    業界怎麼做、我們怎麼超越：
//    - 業界：Salesforce 的資料匯入精靈有「新增」「更新現有」「新增並更新」三種，用 ID 或外部 ID 對上舊資料
//      （https://help.salesforce.com/s/articleView?id=sf.data_import_wizard.htm ）。我們照做：用戶號對上，新增並更新。
//    - 我們的：預覽先寫出每一戶會變多少錢；付過款的自動擋下來；更新後連結不變，已同意的要重新同意
//      （就我所知是新的：一般匯入工具不知道「付款狀態」；測試量得到：付款後的戶永遠不會被改，已確認的一定變回待確認）。
//    - 不做的：Excel 裡沒有的戶不刪（刪錯了收不回來，要刪請直接在試算表刪）；不做欄位一格一格合併（整戶換新比較不會亂）；
//      不做復原（Google 試算表本來就有版本紀錄）。
// 10. 2026-11-29 使用者：「如果匯進 Excel 之後，他又想把這全部的資料刪掉，重新匯一份完整的新檔案；又或者是有某一戶已經繳過錢了，
//     但臨時又要新增新的人進去那一戶……都要讓樞理可以在網頁上直接操作，然後我們的記錄資料也不會亂掉」。
//     使用者選了：刪掉 = 作廢、留著紀錄；付過錢又加人 = 信眾自己補差額。（第 9 點「付過款的跳過」改成下面這樣）
//     規則照「錢」算：應付（現在的資料算出來的）、已收（樞理按過「已收到款項」的）：
//     a. 已付款的戶再匯入、金額變多：變回「待確認」，信眾打開同一個連結看到「已付 X，還要補 Y」，再按同意、轉帳、回報，樞理收到後變「已付款」。
//     b. 金額變少：變「待退款」，寫出要退多少；樞理退完按「已退款」→ 已付款。金額一樣（例如只改名字）：還是已付款。
//     c. 作廢一戶：連結停用（信眾看到「這個連結已經停用了」）；收過錢的變「待退款」，退完按「已退款」→ 已作廢。可以「取消作廢」。
//     d. 全部作廢：收過錢的、信眾回報轉帳還沒對帳的不動（要一戶一戶處理）；作廢過的戶號再匯入 = 恢復，連結不變。
//     e. 信眾回報轉帳、還沒對帳的戶（錢在路上）不能更新：要先對帳。
//     f. 改回未收：回到收這筆之前收過的金額（補款那次按錯，不會把第一次收的也洗掉）。
//     g. 每次改動都寫進試算表「異動紀錄」分頁：時間、動作、戶號、狀態前→後、應付前→後、已收前→後。
//     h. 網頁和試算表用同一份規則：js/household.js 和 tools/lamp-sheet.gs 的 <shared-rules> 那段一字不差（測試比對）。
//     i. 2026-11-29 審查（同家族另一個模型，Codex 額度用完）後補的：
//        - 改回未收只扣「最後一筆收款」；退過款就不能改回（不然已退的錢又算一次）。
//        - 樞理按收款、退款時送「畫面上寫的金額」，跟現在的不一樣（別人剛改過）就不記，請他重新整理。
//        - 信眾按同意、回報時送「看到的資料版本」，樞理剛更新過就擋下來、重新讀資料（不會同意到舊資料）。
//        - 補差額時舊的末五碼清掉；錢在路上（已回報付款）的不能作廢；應付 0 元的同意以後就好了、不用回報。
//        - 收款以後改回未收：沒回報過轉帳的回到「待確認」（信眾沒同意過就不會變成已確認）。
//        - 試算表那邊先加新明細、再刪舊明細、最後才改家戶；異動紀錄最後一次寫進去（佔鎖比較短）。
//        - 預覽用試算表「設定」裡的價錢算（跟試算表算的一樣）。
//        - 量法：隨機亂按 2 萬次檢查錢對得上（第 10j 點）；Apps Script 用假的試算表真的跑（test/lamp-sheet-run.test.mjs）。
//     業界怎麼做、我們怎麼超越：
//     - 業界：會計上不刪單據，用「作廢」留下紀錄（統一發票作廢要保存原本那張，不能直接刪）；
//       訂單系統改單後收「差額」或退款是常見做法（Shopify 編輯已付款訂單會算出要補或要退的金額：
//       https://help.shopify.com/en/manual/fulfillment/managing-orders/editing-orders ）。我們照做：作廢不刪、照差額補或退。
//       樂觀鎖（寫入時帶「我看到的版本或金額」，對不上就拒絕）是業界標準做法（HTTP If-Match：https://www.rfc-editor.org/rfc/rfc9110#name-if-match ），
//       我們收款、退款、同意、回報都照做。網頁和試算表共用一份規則：業界通常用建置工具（例如 clasp 加打包）從同一份原始碼產生兩邊；
//       我們沒有建置步驟，改成測試比對兩份文字一字不差——這是照業界的精神做的簡化版，不算新。
//     - 我們的（比業界多的、要量得到）：狀態是照「應付 − 已收」算的，不另外記，所以「寫已付款、其實沒收齊」寫不出來
//       （第 10j 點隨機亂按 2 萬次都對得上；這只保證系統裡兩個數字一致，不保證跟銀行的錢一樣——那要靠樞理對帳）。
//     - 不做的：真的刪除（選了作廢）；部分付款（只能整筆收；要記的話之後改成「收付款明細帳」，已收 = 加總）；
//       撤銷更早的收款（只能撤最後一筆）；信用卡退款（綠界還沒接）。
// 8. 2026-11-29 跑流程發現：試算表會把像日期的字自己改成日期（Excel 寫 060/01/01，信眾頁變成 1960/01/01）。
//    實際的生日寫成「56.01.05」（民國）。生日一定照原樣存成文字，不讓試算表改。
// 7. 2026-11-29 使用者：「分頁關掉以前都記得」「不然按『看』看完之後回上一頁都要重新打密碼」：
//    - 樞理登入成功後，同一個分頁重新整理、按「看」再回上一頁：不用再打密碼，自動登入。
//    - 關掉分頁再打開：要重新打密碼（存在 sessionStorage，不存 localStorage）。
//    - 記住的密碼不對了（樞理在試算表改了密碼）：忘掉，回到登入，說「請重新輸入密碼」。
//    - 有「登出」：忘掉密碼、收起工具。瀏覽器不給存（私密瀏覽）：照舊每次登入，不出錯。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rememberPassword, recallPassword, forgetPassword } from "../js/admin-session.js";
import {
  findHeader,
  readRows,
  guessBreaks,
  guessSize,
  guessSizes,
  hasHids,
  groupHouseholds,
  checkImport,
  householdTotal,
  amountMismatch,
  cardAmount,
  cleanLast5,
  householdLink,
  readHouseholdHash,
  personLines,
  planImport,
  STATUS,
  settle,
  amountDue,
  refundDue,
  canUpdate,
  canVoidInBatch,
  afterUpdate,
  afterVoid,
  afterUnvoid,
  afterReceive,
  afterUnreceive,
  afterRefund,
  afterConfirm,
  afterReport
} from "../js/household.js";
import { createStore } from "../js/lamp-store.js";

const HEAD = ["", "生 日", "時辰", "光明燈項目", "生肖", "祭改項目", "地　　址", "收費日", "金額", "總計"];
const row = (name, lamp, address, amount = "", jigai = "") => [name, "", "", lamp, "", jigai, address, "", amount, ""];

test("1. 找標題列：空白、全形空白不算；名字欄沒標題就是第一欄", () => {
  const h = findHeader([["115年光明燈名冊"], HEAD]); // 最上面的大標題不能當成標題列
  assert.equal(h.at, 1);
  assert.deepEqual([h.cols.name, h.cols.birth, h.cols.lamp, h.cols.jigai, h.cols.address, h.cols.amount], [0, 1, 3, 5, 6, 8]);
  assert.equal(findHeader([["隨便"], ["什麼"]]), null);
});

test("1. 截圖那一列讀得出來", () => {
  const { records, error } = readRows([HEAD, row("範例工業(股)", "生意興隆", "彰化縣某鄉某某路1巷2號", "3600")]);
  assert.equal(error, null);
  assert.equal(records[0].name, "範例工業(股)");
  assert.deepEqual(records[0].lamps, ["生意興隆"]);
  assert.equal(records[0].amount, 3600);
  assert.equal(records[0].row, 2);
});

test("1. 名字空白 = 同一個人的下一盞燈；沒燈的列跳過", () => {
  const { records } = readRows([HEAD, row("王大明", "光明", "台中市1號", "3600"), row("", "元辰", "", "1200"), row("小計", "", "", "4800")]);
  assert.equal(records.length, 2);
  assert.equal(records[1].name, "王大明");
  assert.equal(records[1].address, "台中市1號");
  assert.equal(records[1].continued, true);
});

test("2. 分戶：地址換了就是下一戶，同一個人不分開，臺台算一樣", () => {
  const { records } = readRows([
    HEAD,
    row("王大明", "光明", "臺中市1號"),
    row("", "元辰", ""),
    row("王小美", "光明", "台中市 1號"),
    row("李四", "光明", "台北市2號"),
    row("李四", "財神", "台北市3號")
  ]);
  assert.deepEqual(guessBreaks(records), [true, false, false, true, false]);
});

test("3. 大小：先看金額（3600 大、1200 小），沒寫金額才照名目，都不知道 null", () => {
  const catalog = { big: ["光明"], small: ["元辰"] };
  assert.equal(guessSize("光明", 1200, catalog), "small"); // 實際資料同一個名目有大有小：金額說了算
  assert.equal(guessSize("生意興隆", 3600, catalog), "big");
  assert.equal(guessSize("生意興隆", 1200, catalog), "small");
  assert.equal(guessSize("光明", null, catalog), "big");
  assert.equal(guessSize("光明", 1800, catalog), null); // 金額不認得：樞理選
  assert.equal(guessSize("生意興隆", null, catalog), null);
  // 一格寫兩盞：金額是加總的，不能拿來猜
  assert.deepEqual(guessSizes({ lamps: ["甲", "乙"], amount: 3600 }, catalog), [null, null]);
});

test("2-4. 分成一戶一戶、算錢、祭改另計", () => {
  const { records } = readRows([HEAD, row("王大明", "光明", "台中市1號", "3600", "太歲"), row("", "元辰", "", "1200"), row("王小美", "光明", "台中市5號", "3600")]);
  const breaks = [true, false, false]; // 樞理把王小美併進來
  const sizes = [["big"], ["small"], ["big"]];
  const homes = groupHouseholds(records, breaks, sizes);
  assert.equal(homes.length, 1);
  assert.equal(homes[0].name, "王大明");
  assert.equal(homes[0].address, "台中市1號");
  assert.equal(homes[0].people.length, 2);
  assert.deepEqual(homes[0].people[0].lamps, [
    { name: "光明", size: "big" },
    { name: "元辰", size: "small" }
  ]);
  assert.deepEqual(homes[0].people[0].jigai, ["太歲"]);
  assert.deepEqual(householdTotal(homes[0]), { lamps: 8400, jigai: 0, total: 8400 });
  assert.deepEqual(householdTotal(homes[0], { big: 3600, small: 1200, jigai: 500 }), { lamps: 8400, jigai: 500, total: 8900 });
  assert.equal(personLines(homes[0].people[0])[2].separate, true);
});

test("3. 還有燈沒選大小：不能建立", () => {
  const homes = [{ name: "甲", people: [{ name: "甲", lamps: [{ name: "x", size: null }], jigai: [] }] }];
  assert.deepEqual(checkImport(homes), { error: "size", at: 0 });
  homes[0].people[0].lamps[0].size = "small";
  assert.equal(checkImport(homes).error, null);
  assert.equal(checkImport([]).error, "empty");
});

test("3. Excel 金額跟系統算的不一樣：提醒", () => {
  assert.equal(amountMismatch({ amount: 3600, jigai: [] }, ["big"]), null);
  assert.deepEqual(amountMismatch({ amount: 3600, jigai: [] }, ["small"]), { excel: 3600, counted: 1200 });
  assert.equal(amountMismatch({ amount: null, jigai: [] }, ["small"]), null);
});

// 6. 實際資料（2026-11-26）：A 欄「輔助A」（名字＋數字）、名字在後面沒有標題的欄；樞理加了「戶號」「分戶疑問」在最前面
const REAL = ["戶號", "分戶疑問", "輔助A", "", "生  日  ", "時辰", "光明燈項目", "生肖", "逢九(隱藏)", "祭改項目", "", "地             址", "升學&就業", "收費日", "金額", "總計"];
const real = (hid, name, lamp, addr, amount) => [hid, "", `${name}1`, name, "60.01.01", "子", lamp, "羊", "", "太歲當頭 安太歲", "", addr, "", "", amount, "3600"];

test("6. 實際檔案：輔助A 不是名字，名字是沒有標題的那欄；戶號讀得到", () => {
  const h = findHeader([["116年光明燈道親資料"], REAL]);
  assert.deepEqual([h.cols.hid, h.cols.name, h.cols.lamp, h.cols.address, h.cols.amount], [0, 3, 6, 11, 14]);
  const { records } = readRows([["116年光明燈道親資料"], REAL, real("h001", "王秀英", "家運昌隆", "彰化1號", "3600")]);
  assert.equal(records[0].name, "王秀英");
  assert.equal(records[0].hid, "H001");
  // 沒有戶號欄的原始檔：A 欄輔助A、B 欄名字
  const orig = REAL.slice(2);
  assert.equal(findHeader([orig]).cols.name, 1);
});

test("6. 有戶號：照戶號分戶（沒排在一起也是同一戶），沒戶號的戶擋下來", () => {
  const { records } = readRows([
    REAL,
    real("H001", "王秀英", "家運昌隆", "彰化1號", "3600"),
    real("H001", "王秀英", "身體健康", "彰化1號", "1200"),
    real("H002", "陳阿美", "元神光采", "苗栗", "1200"),
    real("H001", "林志強", "家運康泰", "日本", "3600")
  ]);
  assert.equal(hasHids(records), true);
  const sizes = records.map((r) => guessSizes(r, {}));
  assert.deepEqual(sizes, [["big"], ["small"], ["small"], ["big"]]);
  const homes = groupHouseholds(records, guessBreaks(records), sizes);
  assert.deepEqual(homes.map((h) => [h.hid, h.people.map((p) => p.name), h.idx]), [
    ["H001", ["王秀英", "林志強"], [0, 1, 3]],
    ["H002", ["陳阿美"], [2]]
  ]);
  assert.equal(householdTotal(homes[0]).total, 8400);
  // 戶名是第一位「人」，不是公司
  const co = groupHouseholds(readRows([REAL, real("H009", "範例工業(股)公司", "生意興隆", "彰化", "3600"), real("H009", "王秀英", "家運昌隆", "彰化", "3600")]).records, [true, false], [["big"], ["big"]]);
  assert.equal(co[0].name, "王秀英");
  // 公司的生日、時辰是公式的 0：當作空白
  const zero = real("H009", "某公司", "生意興隆", "彰化", "3600");
  zero[4] = "0";
  zero[5] = "0";
  const z = readRows([REAL, zero]).records[0];
  assert.deepEqual([z.birth, z.hour], ["", ""]);
  assert.equal(checkImport(homes).error, null);
  homes[1].hid = "";
  assert.deepEqual(checkImport(homes), { error: "hid", at: 1 });
  homes[1].hid = "2";
  assert.deepEqual(checkImport(homes), { error: "hid", at: 1 });
});

test("4. 信用卡 +2.8%", () => {
  assert.equal(cardAmount(3600), 3701);
  assert.equal(cardAmount(5400), 5551);
});

test("5. 末五碼、連結", () => {
  assert.equal(cleanLast5(" 01234 "), "01234");
  assert.equal(cleanLast5("０１２３４"), "01234");
  assert.equal(cleanLast5("1234"), null);
  // 連結改成短連結 h/#…（test/source-sheet.test.mjs 13d）；舊的 household.html#h=… 照樣讀得懂
  assert.equal(householdLink("https://x.github.io/site/lamp-admin.html", "abcDEF1234567890"), "https://x.github.io/site/h/?v=2#abcDEF1234567890");
  assert.equal(readHouseholdHash("#h=abcDEF1234567890"), "abcDEF1234567890");
  assert.equal(readHouseholdHash("#h=bad"), null);
});

const fakeStorage = () => {
  const box = new Map();
  return { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
};
const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };

test("7. 樞理的密碼記到分頁關掉：記得、忘掉、不給存也不出錯", () => {
  const s = fakeStorage();
  assert.equal(recallPassword(s), "");
  rememberPassword(s, "abc 123");
  assert.equal(recallPassword(s), "abc 123");
  forgetPassword(s);
  assert.equal(recallPassword(s), "");
  for (const bad of [broken, null, undefined]) {
    assert.doesNotThrow(() => rememberPassword(bad, "x"));
    assert.equal(recallPassword(bad), "");
    assert.doesNotThrow(() => forgetPassword(bad));
  }
});

test("7. 管理頁：用 sessionStorage、一打開就試記住的密碼、密碼不對就忘掉、有登出", () => {
  const view = readFileSync(new URL("../js/admin-session.js", import.meta.url), "utf8") + readFileSync(new URL("../js/lamp-admin-view.js", import.meta.url), "utf8");
  const html = readFileSync(new URL("../lamp-admin.html", import.meta.url), "utf8");
  assert.match(view, /sessionStorage/);
  assert.doesNotMatch(view, /localStorage/, "關掉分頁就要忘記");
  assert.match(view, /recallPassword\(/, "一打開就試記住的密碼");
  assert.match(view, /rememberPassword\(/);
  assert.match(view, /forgetPassword\(/);
  assert.match(view, /請重新輸入密碼/);
  assert.match(html, /id="adminLogout"/);
});

test("7b. 「看」在同一個分頁打開那一戶（app 裡、LINE 裡的瀏覽器不開新分頁，按了會沒反應）", () => {
  const view = readFileSync(new URL("../js/lamp-admin-view.js", import.meta.url), "utf8");
  const look = view.split("\n").find((line) => /"看"\)/.test(line));
  assert.ok(look, "找得到做「看」的那一行");
  assert.doesNotMatch(look, /_blank/);
});

test("8. 生日照原樣存成文字（試算表不會改成西元日期）", () => {
  const gs = readFileSync(new URL("../tools/lamp-sheet.gs", import.meta.url), "utf8");
  assert.match(gs, /function asText\(/);
  assert.match(gs, /asText\(String\(person\.birth/);
});

const home = (hid, sizes) => ({ hid, name: `${hid}家`, address: "某地", people: [{ name: `${hid}甲`, birth: "56.01.05", hour: "巳", zodiac: "", address: "某地", lamps: sizes.map((size) => ({ name: "身體健康", size })), jigai: [] }] });

test("9-10. 匯入計畫：新的、更新、錢在路上的跳過", () => {
  const existing = [
    { id: "aaaaaaaaaaaaaaaaaaaa", hid: "H001", status: STATUS.pending, total: 3600 },
    { id: "bbbbbbbbbbbbbbbbbbbb", hid: "H002", status: STATUS.confirmed, total: 3600 },
    { id: "cccccccccccccccccccc", hid: "H003", status: STATUS.reported, total: 3600 },
    { id: "dddddddddddddddddddd", hid: "H004", status: STATUS.paid, total: 3600 }
  ];
  const plan = planImport([home("H001", ["big", "small"]), home("H002", ["big"]), home("H003", ["big"]), home("H004", ["small"]), home("H005", ["big"])], existing);
  assert.deepEqual(plan.items.map((x) => x.kind), ["update", "update", "locked", "update", "new"], "第 10 點：只有回報轉帳還沒對帳的擋下來");
  assert.deepEqual([plan.items[0].before, plan.items[0].after], [3600, 4800]);
  assert.equal(plan.items[1].reconfirm, true, "已確認的要重新同意");
  assert.equal(plan.items[0].reconfirm, false);
  assert.deepEqual([plan.made, plan.updated, plan.locked], [1, 3, 1]);
  assert.deepEqual(plan.send.map((h) => h.hid), ["H001", "H002", "H004", "H005"], "錢在路上的不送");
  // f. 沒有戶號：都是新的
  assert.deepEqual(planImport([home("", ["big"])], existing).items.map((x) => x.kind), ["new"]);
  // e. 全部都跳過
  assert.equal(planImport([home("H003", ["big"])], existing).send.length, 0);
});

test("9-10. 第二次匯入（試用模式）：更新後連結不變、金額重算、已確認變回待確認、錢在路上的不動", async () => {
  const box = new Map();
  const storage = { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
  const store = createStore({ url: "", storage });
  const first = await store.importHouseholds("1234", [home("H001", ["big"]), home("H002", ["big"])]);
  assert.equal(first.ok, true);
  const [h1, h2] = first.made;
  await store.confirmHousehold(h1.id);
  await store.confirmHousehold(h2.id);
  await store.reportPayment(h2.id, "12345");
  const second = await store.importHouseholds("1234", [home("H001", ["big", "small"]), home("H002", ["small"]), home("H003", ["big"])]);
  assert.equal(second.ok, true);
  assert.deepEqual(second.updated.map((x) => [x.hid, x.id]), [["H001", h1.id]], "連結不變");
  assert.deepEqual(second.skipped, ["H002"]);
  assert.deepEqual(second.made.map((x) => x.hid), ["H003"]);
  const after1 = (await store.loadHousehold(h1.id)).household;
  assert.equal(after1.total, 4800);
  assert.equal(after1.status, STATUS.pending, "已確認的要再按一次同意");
  assert.equal(after1.people[0].lamps.length, 2);
  const after2 = (await store.loadHousehold(h2.id)).household;
  assert.deepEqual([after2.total, after2.status, after2.last5], [3600, STATUS.reported, "12345"], "錢在路上的不動");
});

test("9-10. 試算表和管理頁：照戶號更新、擋錢在路上的、換掉舊明細、確認時間清掉", () => {
  const gs = readFileSync(new URL("../tools/lamp-sheet.gs", import.meta.url), "utf8");
  const view = readFileSync(new URL("../js/lamp-admin-view.js", import.meta.url), "utf8");
  const imp = gs.match(/function importHouseholds[\s\S]*?\n}/)[0];
  assert.doesNotMatch(imp, /error: "exists"/, "建過的戶號不再整份擋下來");
  assert.match(imp, /skipped/);
  assert.match(imp, /updated/);
  assert.match(imp, /canUpdate\(/, "錢在路上的不改");
  assert.match(gs, /deleteRows/, "舊的明細刪掉換新的");
  assert.match(imp, /確認時間/);
  assert.match(view, /planImport\(/);
  assert.match(view, /新的一戶/);
  assert.match(view, /不能改/);
  assert.match(view, /沒有要建立或更新的戶/);
});

const paidHome = (total) => ({ total, paid: total, lastReceived: total, voided: false, version: 1, status: STATUS.paid, last5: "11111", method: "轉帳" });

test("10a. 付過款又加人：變待確認、要補差額、舊末五碼清掉；同意、回報、收款後變已付款；改回未收只扣這一筆", () => {
  let h = afterUpdate(paidHome(3600), 4800);
  assert.deepEqual([h.status, amountDue(h), refundDue(h), h.last5, h.version], [STATUS.pending, 1200, 0, "", 2]);
  h = afterConfirm(h);
  assert.equal(h.status, STATUS.confirmed);
  h = afterReport(h, "22222");
  assert.deepEqual([h.status, h.last5], [STATUS.reported, "22222"]);
  assert.equal(canUpdate(h), false, "e. 錢在路上不能更新");
  assert.equal(afterVoid(h), null, "e. 錢在路上也不能作廢");
  assert.equal(afterReceive(h, 4800), null, "畫面上的金額跟現在欠的不一樣：不收");
  h = afterReceive(h, 1200);
  assert.deepEqual([h.status, h.paid, amountDue(h)], [STATUS.paid, 4800, 0]);
  const undo = afterUnreceive(h);
  assert.deepEqual([undo.status, undo.paid, amountDue(undo)], [STATUS.reported, 3600, 1200], "f. 第一次收的 3600 還在");
  assert.equal(afterReceive(h, 0), null, "沒有欠錢不能再收");
});

test("10b. 付過款又減燈：待退款，退好變已付款；退過款不能改回未收；金額一樣還是已付款", () => {
  let h = afterUpdate(paidHome(4800), 3600);
  assert.deepEqual([h.status, refundDue(h), amountDue(h)], [STATUS.refund, 1200, 0]);
  assert.equal(afterRefund(h, 2400), null, "畫面上的退款金額跟現在的不一樣：不記");
  h = afterRefund(h, 1200);
  assert.deepEqual([h.status, h.paid], [STATUS.paid, 3600]);
  assert.equal(afterUnreceive(h), null, "審查第 1 點：退過款再改回未收，錢不能憑空變多");
  assert.equal(afterRefund(h, 0), null, "沒有要退的不能按已退款");
  const same = afterUpdate(paidHome(3600), 3600);
  assert.deepEqual([same.status, same.last5], [STATUS.paid, "11111"], "錢一樣：還是已付款，末五碼留著");
});

test("10c-d. 作廢：沒收過錢變已作廢、收過錢要退；取消作廢；再匯入就恢復；全部作廢不動有錢的", () => {
  const unpaid = { total: 3600, paid: 0, lastReceived: 0, voided: false, version: 1, status: STATUS.confirmed, last5: "" };
  const v = afterVoid(unpaid);
  assert.deepEqual([v.status, v.voided, amountDue(v)], [STATUS.voided, true, 0]);
  assert.equal(afterConfirm(v), null, "作廢的不能同意");
  assert.equal(afterReport({ ...v, status: STATUS.confirmed }, "12345"), null, "作廢的不能回報");
  assert.equal(afterUnvoid(v).status, STATUS.pending);
  assert.equal(afterUnvoid(unpaid), null);
  const back = afterUpdate(v, 4800);
  assert.deepEqual([back.voided, back.status, amountDue(back)], [false, STATUS.pending, 4800]);
  let pv = afterVoid(paidHome(3600));
  assert.deepEqual([pv.status, refundDue(pv)], [STATUS.refund, 3600]);
  pv = afterRefund(pv, 3600);
  assert.deepEqual([pv.status, pv.paid], [STATUS.voided, 0]);
  assert.equal(canVoidInBatch(unpaid), true);
  assert.equal(canVoidInBatch(paidHome(3600)), false);
  assert.equal(canVoidInBatch({ ...unpaid, status: STATUS.reported }), false);
  assert.equal(canVoidInBatch(v), false, "作廢過的不用再作廢");
});

test("10i. 應付 0 元（只有祭改另計）：同意以後就好了，不用回報、不會卡住", () => {
  const zero = { total: 0, paid: 0, lastReceived: 0, voided: false, version: 1, status: STATUS.pending, last5: "" };
  const c = afterConfirm(zero);
  assert.equal(c.status, STATUS.confirmed);
  assert.equal(afterReport(c, "12345"), null, "不用付錢就不能回報");
  assert.equal(afterReceive(c, 0), null);
  assert.equal(canUpdate(c), true);
  assert.equal(canVoidInBatch(c), true);
});

test("10j. 隨機亂按 2 萬次：錢永遠對得上", () => {
  let seed = 7;
  const rand = (n) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % n);
  const totals = [0, 1200, 3600, 4800, 6000];
  for (let run = 0; run < 400; run++) {
    let h = { total: totals[1 + rand(4)], paid: 0, lastReceived: 0, voided: false, version: 1, status: STATUS.pending, last5: "", method: "" };
    for (let step = 0; step < 50; step++) {
      const before = h;
      const ops = [
        () => afterUpdate(h, totals[rand(5)]),
        () => afterConfirm(h),
        () => afterReport(h, "12345"),
        () => afterReceive(h, amountDue(h)),
        () => afterReceive(h, amountDue(h) + 1200),
        () => afterUnreceive(h),
        () => afterRefund(h, refundDue(h)),
        () => afterVoid(h),
        () => afterUnvoid(h)
      ];
      const k = rand(ops.length);
      if (k === 0 && !canUpdate(h)) continue;
      const next = ops[k]();
      if (!next) continue;
      h = next;
      const where = `第 ${run} 輪第 ${step} 步（動作 ${k}）`;
      assert.ok(h.paid >= 0, `${where}：已收不會是負的`);
      assert.equal(h.status, h.voided ? (h.paid > 0 ? STATUS.refund : STATUS.voided) : h.status, where);
      if (k === 5) assert.ok(h.paid <= before.paid, `${where}：改回未收不會讓已收變多`);
      if (k === 6) assert.ok(h.paid <= before.paid, `${where}：退款不會讓已收變多`);
      if (h.status === STATUS.paid) assert.equal(h.paid, h.total, `${where}：已付款就是剛好收齊`);
      if (h.status === STATUS.refund) assert.ok(refundDue(h) > 0, `${where}：待退款一定有錢要退`);
      if (h.status === STATUS.reported) assert.ok(amountDue(h) > 0, `${where}：已回報付款一定有錢可以收`);
      if (h.status === STATUS.confirmed && before.status === STATUS.pending) assert.equal(k, 1, `${where}：只有信眾按同意才會變已確認`);
    }
  }
});

test("10h. 網頁和試算表的規則一字不差", () => {
  const block = (f) => {
    const t = readFileSync(new URL(f, import.meta.url), "utf8");
    const m = t.match(/\/\/ <shared-rules>[\s\S]*?\/\/ <\/shared-rules>/);
    assert.ok(m, `${f} 有 <shared-rules>`);
    return m[0].replace(/\r/g, "");
  };
  assert.equal(block("../js/household.js"), block("../tools/lamp-sheet.gs"));
});

test("10. 試用模式：作廢、取消作廢、全部作廢、已退款、補款", async () => {
  const box = new Map();
  const storage = { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
  const store = createStore({ url: "", storage });
  const { made } = await store.importHouseholds("1234", [home("H001", ["big"]), home("H002", ["big"]), home("H003", ["small"])]);
  const [a, b, c] = made.map((x) => x.id);
  await store.markPaid("1234", a, true, 3600);
  const all = await store.voidAll("1234");
  assert.deepEqual([all.ok, all.voided.sort(), all.kept], [true, ["H002", "H003"], ["H001"]]);
  assert.equal((await store.loadHousehold(b)).household.status, STATUS.voided);
  assert.equal((await store.unvoidHousehold("1234", b)).household.status, STATUS.pending);
  const pv = await store.voidHousehold("1234", a);
  assert.equal(pv.household.status, STATUS.refund);
  assert.equal((await store.refundHousehold("1234", a, 1)).ok, false, "退款金額對不上：不記");
  assert.equal((await store.refundHousehold("1234", a, 3600)).household.status, STATUS.voided);
  const again = await store.importHouseholds("1234", [home("H003", ["small", "big"])]);
  assert.deepEqual(again.updated.map((x) => x.id), [c], "作廢過的戶號再匯入：恢復，連結不變");
  assert.equal((await store.loadHousehold(c)).household.status, STATUS.pending);
  assert.equal((await store.voidHousehold("wrong", c)).ok, false, "要密碼");
  // 審查第 3 點：信眾手上是舊資料（版本 1），樞理剛更新成版本 2：按同意要被擋，請他重新讀
  const seen = (await store.loadHousehold(c)).household.version;
  await store.importHouseholds("1234", [home("H003", ["big"])]);
  assert.equal((await store.confirmHousehold(c, seen)).error, "changed");
  const fresh = (await store.loadHousehold(c)).household.version;
  assert.equal((await store.confirmHousehold(c, fresh)).household.status, STATUS.confirmed);
});

test("10. 試算表、管理頁、信眾頁都接上", () => {
  const gs = readFileSync(new URL("../tools/lamp-sheet.gs", import.meta.url), "utf8");
  const admin = readFileSync(new URL("../js/lamp-admin-view.js", import.meta.url), "utf8");
  const page = readFileSync(new URL("../js/household-view.js", import.meta.url), "utf8");
  for (const a of ["voidHousehold", "unvoidHousehold", "voidAll", "refundHousehold"]) assert.match(gs, new RegExp(`action === "${a}"`), a);
  assert.match(gs, /異動紀錄/);
  for (const f of ["importHouseholds", "markPaid", "voidHousehold", "unvoidHousehold", "voidAll", "refundHousehold", "confirmHousehold", "reportPayment"]) {
    const body = gs.match(new RegExp(`function ${f}\\([\\s\\S]*?\\n}`))[0];
    assert.match(body, /logChange\(|changeHome\(/, `${f} 寫異動紀錄`);
  }
  assert.match(gs.match(/function changeHome\([\s\S]*?\n}/)[0], /logChange\(/, "changeHome 會寫異動紀錄");
  assert.match(gs, /"作廢時間"/);
  assert.match(gs, /"最後一筆收款", "資料版本"\]/, "新欄位加在最後面");
  for (const t of ["全部作廢", "取消作廢", "已退款", "作廢"]) assert.match(admin, new RegExp(t), t);
  assert.match(page, /這個連結已經停用了/);
  assert.match(page, /還要補/);
  assert.match(page, /退還/);
  assert.match(page, /confirmHousehold\(id, home\.version\)/, "同意時送看到的版本");
  assert.match(page, /reportPayment\(id, last5, home\.version\)/, "回報時送看到的版本");
  assert.match(page, /"changed"[\s\S]{0,80}start\(\)/, "版本對不上就重新讀");
  assert.match(page, /這次不用付款/, "應付 0 元");
  assert.match(admin, /markPaid\(password, h\.id, true, amountDue\(h\)\)/, "收款送畫面上的金額");
  assert.match(admin, /refundHousehold\(password, h\.id, refundDue\(h\)\)/, "退款送畫面上的金額");
  assert.match(admin, /planImport\(homes, listed, sheetPrices\)/, "預覽用試算表的價錢");
});
