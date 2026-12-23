// 祭改的兩個畫面（規格 docs/spec-jigai.md J7–J23、J29）：信眾頁 jigai.html、樞理頁 jigai-admin.html。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { untag } from "./untag.mjs";
import { rosterCsv, slipState } from "../js/jigai.js";

const read = (p) => (existsSync(new URL(`../${p}`, import.meta.url)) ? readFileSync(new URL(`../${p}`, import.meta.url), "utf8") : "");
const page = () => untag(read("jigai.html"));
const has = (html, id) => html.includes(`id="${id}"`);
const tagOf = (html, id) => html.match(new RegExp(`<[a-z]+[^>]*\\bid="${id}"[^>]*>`))?.[0] ?? ""; // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp -- id 只來自這個檔案寫死的字串
const text = (html) => html.replace(/<[^>]+>/g, "").replace(/\s+/g, "");

test("J7. 信眾頁：不給搜尋引擎收、跟光明燈頁一樣的樣式、LINE 標題、載入畫面程式", () => {
  const html = read("jigai.html");
  assert.match(html, /<meta name="robots" content="noindex" \/>/);
  assert.match(html, /<link rel="stylesheet" href="pages.css" \/>\s*<link rel="stylesheet" href="brand.css" \/>/);
  assert.match(html, /<body class="brand-page">/);
  assert.match(html, /<meta property="og:title" content="祭改核對" \/>/);
  assert.match(html, /<script type="module" src="js\/jigai-view\.js"><\/script>/);
  for (const id of ["roundName", "roundDate", "roundDeadline", "homeTitle", "people", "totalAmount"]) assert.ok(has(html, id), id);
});

test("J9/J11. 信眾不能改項目：沒有勾選框；只有一個確認按鈕；寫「項目要調整，請聯絡樞理」", () => {
  const html = page();
  assert.doesNotMatch(html, /type="checkbox"/);
  assert.equal(html.match(/<button[^>]*id="confirmBtn"/g)?.length, 1);
  assert.ok(text(html).includes("項目要調整，請聯絡樞理。"));
});

test("J12. 付款：帳號一鍵複製、金額、末五碼", () => {
  const html = page();
  for (const id of ["payStep", "bankName", "copyAccount", "bankHolder", "copyAmount", "last5", "reportBtn"]) assert.ok(has(html, id), id);
  assert.match(tagOf(html, "last5"), /maxlength="5"/);
  assert.match(tagOf(html, "payStep"), /\bhidden\b/);
});

test("J13. 確認以後寫「如需更改請聯絡樞理」", () => {
  assert.ok(text(page()).includes("如需更改請聯絡樞理。"));
});

test("J8/J14/J16/J16b/J15. 信眾頁程式：項目小字、停用、全家沒排、樞理剛更新、沒送出去", () => {
  const js = read("js/jigai-view.js");
  assert.match(js, /itemNote\(/, "J8 每個項目下面一行小字");
  for (const words of ["這張祭改單已經停用了", "今年沒有為您家人排祭改；要做請聯絡樞理", "樞理剛更新了項目，請再看一次", "沒有送出去，請再按一次"]) assert.ok(js.includes(words), words);
  assert.match(js, /addEventListener\("hashchange", \(\) => location\.reload\(\)\)/);
});

test("畫面程式不用 innerHTML（信眾、樞理打的字不會變成網頁程式）", () => {
  for (const f of ["js/jigai-view.js", "js/jigai-admin-view.js"]) {
    const js = read(f);
    assert.ok(js.length > 500, `${f} 存在`);
    assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|outerHTML/, f);
  }
});

test("J17–J23. 樞理頁：回後台入口、登入、開一期、替所有戶做單、篩選、總計、名單、排項目、下載名冊", () => {
  const html = read("jigai-admin.html");
  assert.match(html, /<meta name="robots" content="noindex" \/>/);
  assert.match(html, /<a class="back-hub" href="admin.html">← 後台入口<\/a>/);
  for (const id of ["adminPassword", "adminLogin", "roundSelect", "roundName", "roundDate", "roundDeadline", "saveRound", "makeAll", "statusFilter", "totals", "slipTable", "planBox", "planPeople", "savePlan", "downloadRoster"]) {
    assert.ok(has(html, id), id);
  }
  assert.match(tagOf(html, "roundDeadline"), /type="date"/);
  assert.match(tagOf(html, "planBox"), /\bhidden\b/);
  const head = html.match(/<thead>[\s\S]*?<\/thead>/)?.[0] ?? "";
  assert.deepEqual([...head.matchAll(/<th>([^<]+)<\/th>/g)].map((m) => m[1]), ["戶號", "戶名", "狀態", "應付", "末五碼", "連結", "處理"]);
  assert.match(html, /<script type="module" src="js\/jigai-admin-view\.js"><\/script>/);
});

test("J29. 後台程式還沒重新部署：寫「後台程式還沒更新」，不是一片空白", () => {
  assert.match(read("js/jigai-admin-view.js"), /unknown: "後台程式還沒更新/);
});

test("J20. 名單上的狀態", () => {
  const s = { status: "未確認", total: 700, voided: false };
  assert.equal(slipState(s), "未回覆");
  assert.equal(slipState({ ...s, total: 0 }), "這次不做");
  assert.equal(slipState({ ...s, status: "已確認" }), "已確認待付款");
  assert.equal(slipState({ ...s, status: "已回報" }), "已回報");
  assert.equal(slipState({ ...s, status: "已收款" }), "已收款");
  assert.equal(slipState({ ...s, voided: true }), "已作廢");
});

test("J23. 名冊：每個人一列，姓名、生日、時辰、項目；這次不做、作廢的不列；Excel 打得開（BOM）；不會變成公式", () => {
  const slips = [
    { hid: "H001", name: "甲家", status: "已收款", voided: false, people: [{ name: "=甲一", birth: "61.09.18", hour: "巳", items: ["base", "bucaiku"] }, { name: "甲二", birth: "", hour: "", items: [] }] },
    { hid: "H002", name: "乙家", status: "已確認", voided: true, people: [{ name: "乙一", birth: "", hour: "", items: ["base"] }] }
  ];
  const csv = rosterCsv({ name: "116 年新春祭改" }, slips);
  assert.ok(csv.startsWith("﻿"));
  const rows = csv.slice(1).trim().split("\r\n");
  assert.deepEqual(rows, ["戶號,戶名,姓名,生日,時辰,項目,金額,狀態", "H001,甲家,'=甲一,61.09.18,巳,祭改、補財庫,1800,已收款"]);
});

test("後台入口的「祭改」卡片連到樞理頁（不再寫還在做）", () => {
  const hub = read("admin.html");
  assert.match(hub, /<a class="hub-card" href="jigai-admin.html">\s*<h2>祭改<\/h2>/);
  assert.doesNotMatch(hub, /<div class="hub-card soon"[^>]*>\s*<h2>祭改<\/h2>/);
});

test("信眾頁的字可以在素材後台改：三個清單都有 jigai.html", () => {
  assert.match(read("tools/tag_texts.py"), /PAGES = \[[^\]]*"jigai\.html"/);
  assert.match(read("js/text-slots.js"), /\{ file: "jigai\.html", name: "祭改核對" \}/);
  assert.match(read("tools/asset-sheet.gs"), /const TEXT_FILES = \[[^\]]*"jigai\.html"/);
});

test("項目說明：服務頁稱呼「你」、登記頁稱呼「您」，共用的說明兩個都不寫；只在標點後面換行", async () => {
  const { JG_ITEMS, itemNote } = await import("../js/jigai.js");
  for (const i of JG_ITEMS) assert.doesNotMatch(itemNote(i.id), /[你您]/, i.name);
  const css = readFileSync(new URL("../brand.css", import.meta.url), "utf8");
  const rule = css.match(/\.jg-note \{([^}]*)\}/)[1];
  assert.match(rule, /word-break: keep-all;/);
  assert.match(rule, /overflow-wrap: anywhere;/);
});
