// 光明燈拿掉祭改（docs/spec-jigai.md J1–J6）：祭改另外做（jigai.html），光明燈的匯入、信眾頁、後台、試算表都不再有祭改。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readRows, groupHouseholds, guessBreaks, householdTotal, personLines, amountMismatch, DEFAULT_PRICES } from "../js/household.js";
import { loadScript } from "./fake-sheet.mjs";

const sheetRows = (gs, name) => gs.book.getSheetByName(name).rows;
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const HEAD = ["uid", "", "生 日", "時辰", "光明燈項目", "生肖", "祭改項目", "", "地 址", "金額"];
const line = (uid, name, lamp, jigai, amount) => [uid, name, "61.09.18", "巳", lamp, "鼠", jigai, "", "高雄市1號", amount];

test("J1. 匯入 Excel：祭改項目那欄不讀；只有祭改、沒有燈的列跳過", () => {
  const { records, error } = readRows([HEAD, line("H00101", "甲", "身體健康", "太歲", "3600"), line("H00102", "乙", "", "補運", "")]);
  assert.equal(error, null);
  assert.equal(records.length, 1, "只有祭改的那一列不算");
  assert.equal("jigai" in records[0], false);
  const homes = groupHouseholds(records, guessBreaks(records), [["big"]]);
  assert.equal("jigai" in homes[0].people[0], false);
});

test("J2. 光明燈信眾頁：沒有祭改那幾列、沒有「祭改費用另計」", () => {
  const person = { name: "甲", lamps: [{ name: "身體健康", size: "big" }], jigai: ["太歲"] };
  assert.deepEqual(personLines(person), [{ label: "大燈・身體健康", amount: 3600 }], "舊資料帶著祭改也不顯示");
  assert.doesNotMatch(read("household.html"), /祭改/);
  assert.doesNotMatch(read("js/household-view.js"), /jigai|祭改/);
});

test("J3. 光明燈後台：名單不顯示祭改", () => {
  assert.doesNotMatch(read("js/lamp-admin-view.js"), /jigai|祭改/);
});

test("J4. 應付＝光明燈合計；不再有祭改價錢", () => {
  assert.deepEqual(DEFAULT_PRICES, { big: 3600, small: 1200 });
  const home = { people: [{ lamps: [{ size: "big" }, { size: "small" }], jigai: ["太歲"] }] };
  assert.deepEqual(householdTotal(home, { big: 3600, small: 1200, jigai: 500 }), { lamps: 4800, total: 4800 });
  assert.equal(amountMismatch({ amount: 3600, jigai: ["太歲"] }, ["big"], { big: 3600, small: 1200, jigai: 500 }), null);
});

test("J4/J5. 試算表：新匯入不寫祭改明細、祭改合計留空、應付＝光明燈；欄位不刪", () => {
  const gs = loadScript();
  const made = gs.post({
    action: "importHouseholds",
    password: "pw",
    households: [{ hid: "H001", name: "甲", address: "某地", people: [{ uid: "H00101", name: "甲", birth: "", hour: "", zodiac: "", address: "某地", lamps: [{ name: "身體健康", size: "big" }], jigai: ["太歲"] }] }]
  });
  assert.equal(made.ok, true, JSON.stringify(made));
  const home = sheetRows(gs, "家戶");
  const header = home[0];
  assert.ok(header.includes("祭改合計"), "欄位留著，舊資料才不會錯位");
  const row = home[1];
  assert.equal(row[header.indexOf("祭改合計")], "");
  assert.equal(row[header.indexOf("應付金額")], 3600);
  assert.ok(!sheetRows(gs, "家戶明細").some((r) => r.includes("祭改")), "不寫祭改明細");
  assert.equal(gs.get({ action: "household", id: made.made[0].id }).household.total, 3600);
});

test("J5. 試算表裡舊的祭改明細：不顯示、不算錢", () => {
  const gs = loadScript();
  const made = gs.post({
    action: "importHouseholds",
    password: "pw",
    households: [{ hid: "H001", name: "甲", address: "某地", people: [{ uid: "H00101", name: "甲", birth: "", hour: "", zodiac: "", address: "某地", lamps: [{ name: "身體健康", size: "big" }] }] }]
  });
  const id = made.made[0].id;
  const detail = sheetRows(gs, "家戶明細");
  const lamp = detail.find((r) => r[0] === id);
  detail.push(lamp.map((v, i) => (i === 7 ? "祭改" : i === 8 ? "太歲" : i === 10 ? "另計" : v)));
  const { household } = gs.get({ action: "household", id });
  assert.equal(household.people[0].lamps.length, 1);
  assert.equal("jigai" in household.people[0], false);
  assert.equal(household.total, 3600);
});

test("J6. 新的試算表不再補祭改價錢", () => {
  assert.doesNotMatch(read("tools/lamp-sheet.gs"), /\["祭改價錢"/);
  const gs = loadScript();
  gs.get({ action: "household", id: "x" });
  assert.ok(!sheetRows(gs, "設定").some((r) => r[0] === "祭改價錢"));
});
