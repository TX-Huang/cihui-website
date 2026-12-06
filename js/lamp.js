// 光明燈共用的設定和名目整理。讀寫試算表在 js/lamp-store.js；規格在 test/lamp.test.mjs。

// Google 試算表的網址（Apps Script 部署成「網頁應用程式」後拿到的網址，做法在 tools/lamp-sheet.gs 最上面）。
// 空的：試用模式（名目只存在這台裝置、密碼 1234、登記不會真的送出）
export const SHEET_URL = "https://script.google.com/macros/s/AKfycbxaPw-2zeU9fLdpZVNOvVkcfkLIJUYemyF9EoKfDx64aQdisaO0z0-9pA4cxtd9J8ya4g/exec";
export const DEMO_PASSWORD = "1234";

// 大燈、小燈各最多 6 個名目（使用者：「各6」）
export const SIZES = { big: "大燈", small: "小燈" };
export const MAX_PER_SIZE = 6;
const LAMP_NAME_MAX = 20;

export const DEMO_CATALOG = {
  big: ["一", "二", "三", "四", "五", "六"].map((n) => `名目${n}（待填）`),
  small: ["一", "二", "三", "四", "五", "六"].map((n) => `名目${n}（待填）`)
};

const tidyList = (list) => (Array.isArray(list) ? list : []).map((t) => String(t ?? "").trim().slice(0, LAMP_NAME_MAX)).filter(Boolean);

export function cleanCatalog(raw) {
  const out = {};
  for (const size of Object.keys(SIZES)) out[size] = [...new Set(tidyList(raw?.[size]))].slice(0, MAX_PER_SIZE);
  return out;
}

// 一盞燈 = 大小＋名目的名字（"big:光明"），不記第幾格：改名、換順序都不會指錯燈
export const lampKey = (size, name) => `${size}:${name}`;
