// 規格 test/household.test.mjs 第 10 點 i：tools/lamp-sheet.gs 不能在本機的 Google 跑，所以這裡做一個假的試算表（只有腳本用到的那幾個功能），
// 讓真的腳本跑一遍，跟試用模式（js/lamp-store.js）跑同一組情境，兩邊的狀態、已收、應付要一樣。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createStore } from "../js/lamp-store.js";
import { STATUS } from "../js/household.js";

const display = (v) => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return `${v.getFullYear()}/${v.getMonth() + 1}/${v.getDate()}`;
  return String(v);
};
// 試算表：開頭 ' 的字存成文字（' 本身不顯示）
const stored = (v) => (typeof v === "string" && v.startsWith("'") ? v.slice(1) : v);

class FakeSheet {
  constructor(name) {
    this.name = name;
    this.rows = [];
    this.rule = null;
  }
  cell(r, c) {
    return this.rows[r - 1]?.[c - 1] ?? "";
  }
  put(r, c, v) {
    while (this.rows.length < r) this.rows.push([]);
    this.rows[r - 1][c - 1] = stored(v);
  }
  getLastRow() {
    for (let r = this.rows.length; r > 0; r--) if (this.rows[r - 1].some((v) => v !== "" && v !== undefined && v !== null)) return r;
    return 0;
  }
  getLastColumn() {
    return Math.max(0, ...this.rows.map((row) => row.reduce((m, v, i) => (v !== "" && v !== undefined && v !== null ? i + 1 : m), 0)));
  }
  getMaxRows() {
    return Math.max(1000, this.rows.length);
  }
  appendRow(values) {
    const r = this.getLastRow() + 1;
    values.forEach((v, i) => this.put(r, i + 1, v));
  }
  deleteRows(start, n) {
    this.rows.splice(start - 1, n);
  }
  getRange(r, c, nr = 1, nc = 1) {
    if (typeof r === "string") {
      const m = /^([A-Z])(\d+)$/.exec(r);
      return this.getRange(Number(m[2]), m[1].charCodeAt(0) - 64);
    }
    const sheet = this;
    const grid = (fn) => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => fn(sheet.cell(r + i, c + j))));
    return {
      getValues: () => grid((v) => v),
      getDisplayValues: () => grid(display),
      getDisplayValue: () => display(sheet.cell(r, c)),
      setValues: (vals) => vals.forEach((row, i) => row.forEach((v, j) => sheet.put(r + i, c + j, v))),
      setValue: (v) => sheet.put(r, c, v),
      getDataValidation: () => sheet.rule,
      setDataValidation: (rule) => {
        sheet.rule = rule;
      },
      createTextFinder: (text) => ({
        matchEntireCell: () => ({
          findNext: () => {
            for (let i = 0; i < nr; i++) if (display(sheet.cell(r + i, c)) === text) return { getRow: () => r + i };
            return null;
          }
        })
      })
    };
  }
}

function loadScript() {
  const sheets = new Map();
  const book = {
    getSheetByName: (n) => sheets.get(n) ?? null,
    insertSheet: (n) => {
      sheets.set(n, new FakeSheet(n));
      return sheets.get(n);
    }
  };
  const cache = new Map();
  const ctx = vm.createContext({
    SpreadsheetApp: {
      getActive: () => book,
      flush: () => {},
      newDataValidation: () => {
        const b = { v: null, requireValueInList: (list, show) => ((b.v = [list, show]), b), build: () => ({ getCriteriaValues: () => b.v }) };
        return b;
      }
    },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: (k) => cache.delete(k) }) },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (text) => ({ setMimeType: () => ({ text }) }) },
    Utilities: { getUuid: () => globalThis.crypto.randomUUID() }
  });
  vm.runInContext(readFileSync(new URL("../tools/lamp-sheet.gs", import.meta.url), "utf8"), ctx);
  book.insertSheet("設定").appendRow(["密碼", "pw"]);
  const call = (out) => JSON.parse(out.text);
  return {
    sheets,
    post: (data) => call(ctx.doPost({ postData: { contents: JSON.stringify(data) } })),
    get: (parameter) => call(ctx.doGet({ parameter }))
  };
}

// 兩邊一樣的介面：gs 的密碼是 pw，試用模式是 1234
function sheetApi() {
  const gs = loadScript();
  const p = "pw";
  return {
    gs,
    importHouseholds: (homes) => gs.post({ action: "importHouseholds", password: p, households: homes }),
    list: () => gs.post({ action: "listHouseholds", password: p }).households,
    load: (id) => gs.get({ action: "household", id }),
    markPaid: (id, paid, seen) => gs.post({ action: "markPaid", password: p, id, paid, seen }),
    refund: (id, seen) => gs.post({ action: "refundHousehold", password: p, id, seen }),
    voidOne: (id) => gs.post({ action: "voidHousehold", password: p, id }),
    unvoid: (id) => gs.post({ action: "unvoidHousehold", password: p, id }),
    voidAll: () => gs.post({ action: "voidAll", password: p }),
    confirm: (id, version) => gs.post({ action: "confirmHousehold", id, version }),
    report: (id, last5, version) => gs.post({ action: "reportPayment", id, last5, version })
  };
}

function demoApi() {
  const box = new Map();
  const storage = { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
  const s = createStore({ url: "", storage });
  const p = "1234";
  const sync = (x) => x; // 試用模式是 async：下面都 await
  return {
    importHouseholds: (homes) => s.importHouseholds(p, homes),
    list: async () => (await s.listHouseholds(p)).households,
    load: (id) => s.loadHousehold(id),
    markPaid: (id, paid, seen) => s.markPaid(p, id, paid, seen),
    refund: (id, seen) => s.refundHousehold(p, id, seen),
    voidOne: (id) => s.voidHousehold(p, id),
    unvoid: (id) => s.unvoidHousehold(p, id),
    voidAll: () => s.voidAll(p),
    confirm: (id, version) => s.confirmHousehold(id, version),
    report: (id, last5, version) => sync(s.reportPayment(id, last5, version))
  };
}

const home = (hid, sizes) => ({
  hid,
  name: `${hid}家`,
  address: "某地",
  people: [{ name: `${hid}甲`, birth: "56.01.05", hour: "巳", zodiac: "", address: "某地", lamps: sizes.map((size) => ({ name: "身體健康", size })), jigai: [] }]
});

// 同一組情境：回傳每一步之後各戶的 [戶號, 狀態, 應付, 已收]，還有每一步的結果（ok / error）
async function scenario(api) {
  const steps = [];
  const snap = async (label, out) => {
    const homes = (await api.list()).map((h) => [h.hid, h.status, h.total, h.paid]).sort();
    steps.push([label, out?.ok ?? null, out?.error ?? null, homes]);
  };
  const ids = {};
  const first = await api.importHouseholds([home("H001", ["big"]), home("H002", ["big"]), home("H003", ["small"])]);
  first.made.forEach((m) => (ids[m.hid] = m.id));
  await snap("匯入 3 戶", first);
  await snap("H001 收 3600", await api.markPaid(ids.H001, true, 3600));
  await snap("H001 加一盞小燈", await api.importHouseholds([home("H001", ["big", "small"])]));
  const v1 = (await api.load(ids.H001)).household.version;
  await snap("H001 同意", await api.confirm(ids.H001, v1));
  await snap("H001 回報", await api.report(ids.H001, "22222", v1));
  await snap("錢在路上再匯入：跳過", await api.importHouseholds([home("H001", ["big"])]));
  await snap("錢在路上不能作廢", await api.voidOne(ids.H001));
  await snap("收款金額不對：不收", await api.markPaid(ids.H001, true, 4800));
  await snap("H001 收 1200", await api.markPaid(ids.H001, true, 1200));
  await snap("改回未收", await api.markPaid(ids.H001, false));
  await snap("再收 1200", await api.markPaid(ids.H001, true, 1200));
  await snap("H001 減成一盞大燈：待退款", await api.importHouseholds([home("H001", ["big"])]));
  await snap("退款金額不對：不記", await api.refund(ids.H001, 1));
  await snap("退 1200", await api.refund(ids.H001, 1200));
  await snap("退過款不能改回未收", await api.markPaid(ids.H001, false));
  await snap("全部作廢", await api.voidAll());
  await snap("作廢的不能同意", await api.confirm(ids.H002));
  await snap("H001 作廢：要退 3600", await api.voidOne(ids.H001));
  await snap("退 3600", await api.refund(ids.H001, 3600));
  await snap("H002 再匯入：恢復", await api.importHouseholds([home("H002", ["big", "big"])]));
  const v2 = (await api.load(ids.H002)).household.version;
  await api.importHouseholds([home("H002", ["big"])]);
  await snap("舊版本按同意：擋下來", await api.confirm(ids.H002, v2));
  await snap("取消作廢 H003", await api.unvoid(ids.H003));
  return { steps, ids };
}

test("10i. Apps Script 用假的試算表真的跑：跟試用模式每一步都一樣", async () => {
  const sheet = sheetApi();
  const fromSheet = await scenario(sheet);
  const fromDemo = await scenario(demoApi());
  for (let i = 0; i < fromSheet.steps.length; i++) assert.deepEqual(fromSheet.steps[i], fromDemo.steps[i], `第 ${i + 1} 步：${fromSheet.steps[i][0]}`);
  const last = Object.fromEntries(fromSheet.steps.at(-1)[3].map(([hid, status, total, paid]) => [hid, { status, total, paid }]));
  assert.deepEqual(last.H001, { status: STATUS.voided, total: 3600, paid: 0 });
  assert.deepEqual(last.H002, { status: STATUS.pending, total: 3600, paid: 0 });
  assert.deepEqual(last.H003, { status: STATUS.pending, total: 1200, paid: 0 });
  // 明細：更新過的戶只剩最新的那幾盞燈（舊的刪掉、沒有重複）
  const h1 = (await sheet.load(fromSheet.ids.H001)).household;
  assert.deepEqual(h1.people.map((p) => p.lamps.length), [1]);
  // 異動紀錄：每個成功的動作都有一列
  const log = sheet.gs.sheets.get("異動紀錄");
  assert.ok(log.getLastRow() > 15, `異動紀錄 ${log.getLastRow()} 列`);
});

test("10i. 舊的試算表（少了後來加的欄位）：標題補上，舊資料照常讀", async () => {
  const sheet = sheetApi();
  const made = sheet.importHouseholds([home("H001", ["big"])]).made;
  const homes = sheet.gs.sheets.get("家戶");
  // 假裝是舊版建的：只留原本的 17 欄
  homes.rows = homes.rows.map((row) => row.slice(0, 17));
  assert.equal(homes.getLastColumn(), 17);
  const out = sheet.markPaid(made[0].id, true, 3600);
  assert.equal(out.household.status, STATUS.paid);
  assert.equal(homes.cell(1, 20), "資料版本");
});
