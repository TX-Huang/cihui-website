// tools/lamp-sheet.gs 不能在本機的 Google 跑：這裡做一個假的試算表（只有腳本用到的那幾個功能），讓真的腳本跑。
// 用的人：test/lamp-sheet-run.test.mjs、test/source-sheet.test.mjs。密碼是 pw。
import { readFileSync } from "node:fs";
import vm from "node:vm";

const display = (v) => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return `${v.getFullYear()}/${v.getMonth() + 1}/${v.getDate()}`;
  return String(v);
};
// 試算表：開頭 ' 的字存成文字（' 本身不顯示）
const stored = (v) => (typeof v === "string" && v.startsWith("'") ? v.slice(1) : v);

export class FakeSheet {
  constructor(name) {
    this.name = name;
    this.rows = [];
    this.rule = null;
  }
  getName() {
    return this.name;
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
  getDataRange() {
    return this.getRange(1, 1, Math.max(this.getLastRow(), 1), Math.max(this.getLastColumn(), 1));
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

// Apps Script 的 Utilities.base64Decode 回傳「有正負號的位元組」陣列（-128～127），這裡照做，腳本才會被測到
const signed = (buf) => Array.from(new Int8Array(buf.buffer, buf.byteOffset, buf.length));
const unsigned = (bytes) => Buffer.from(Uint8Array.from(bytes, (b) => b & 255));
const utilities = {
  getUuid: () => globalThis.crypto.randomUUID(),
  Charset: { UTF_8: "UTF-8" },
  base64Decode: (text) => signed(Buffer.from(String(text), "base64")),
  base64Encode: (data) => (typeof data === "string" ? Buffer.from(data, "utf8") : unsigned(data)).toString("base64"),
  newBlob: (bytes) => ({ getDataAsString: () => unsigned(bytes).toString("utf8") })
};

// github：test/fake-github.mjs 的 FakeGitHub；有給才載入 tools/asset-sheet.gs（素材後台）
// today：() => "YYYY-MM-DD"，Utilities.formatDate 回的「今天」（堂慶截止日用；不給就用真的日期）
export function loadScript({ github = null, assetPassword = "apw", token = github?.token, today = null } = {}) {
  const sheets = new Map();
  const book = {
    getSheetByName: (n) => sheets.get(n) ?? null,
    getSheets: () => [...sheets.values()],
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
    Utilities: { ...utilities, formatDate: (d) => today?.() ?? new Date(d.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10) },
    UrlFetchApp: { fetch: (url, opts) => github.fetch(url, opts) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k === "GITHUB_TOKEN" ? token ?? null : null) }) }
  });
  vm.runInContext(readFileSync(new URL("../tools/lamp-sheet.gs", import.meta.url), "utf8"), ctx);
  vm.runInContext(readFileSync(new URL("../tools/celebration-sheet.gs", import.meta.url), "utf8"), ctx);
  vm.runInContext(readFileSync(new URL("../tools/jigai-sheet.gs", import.meta.url), "utf8"), ctx);
  if (github) vm.runInContext(readFileSync(new URL("../tools/asset-sheet.gs", import.meta.url), "utf8"), ctx);
  book.insertSheet("設定").appendRow(["密碼", "pw"]);
  if (github && assetPassword) book.getSheetByName("設定").appendRow(["素材密碼", assetPassword]);
  const call = (out) => JSON.parse(out.text);
  return {
    sheets,
    book,
    post: (data) => call(ctx.doPost({ postData: { contents: JSON.stringify(data) } })),
    get: (parameter) => call(ctx.doGet({ parameter }))
  };
}
