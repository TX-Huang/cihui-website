// 光明燈登記 ↔ Google 試算表。網站那邊在 js/lamp-store.js，規格在 test/lamp.test.mjs。
// 試算表有三個分頁（第一次用到時會自己建）：
//   「登記」：每登記一次多一列。
//   「燈的名目」：A 欄大燈、B 欄小燈，第 2～7 列各最多 6 個。樞理可以直接在這裡改，或在做連結的頁改。
//   「設定」：B1 那一格是改名目用的密碼（樞理自己打；空的就不能在網頁上改名目）。
//
// 怎麼開通（大約 10 分鐘，用道場的 Google 帳號）：
// 1. 開一個新的 Google 試算表（例如叫「光明燈登記」）。
// 2. 上方選單「擴充功能」→「Apps Script」。把裡面原本的字全部刪掉，貼上這整個檔案，按儲存。
// 3. 右上角「部署」→「新增部署作業」→ 齒輪選「網頁應用程式」：
//    「執行身分」選「我」，「誰可以存取」選「所有人」→ 部署（第一次會要你授權，按允許）。
// 4. 複製它給的「網頁應用程式網址」（https://script.google.com/macros/s/…/exec），
//    貼到 js/lamp.js 的 SHEET_URL = "" 的引號中間。
// 5. 回到試算表，在「設定」分頁的 B1 打一個密碼（樞理記得就好）。
// 以後改了這個檔：「部署」→「管理部署作業」→ 鉛筆 →「版本」選「新版本」→ 部署（網址不變）。
//
// 2026-11-26 加了「一戶一個連結」（樞理匯入 Excel → 每戶核對、付款）。多三個地方（第一次用到時自己建）：
//   「家戶」：一戶一列。狀態是照「應付金額 − 已收款金額」算的（規格 test/household.test.mjs 第 10 點），
//            請在網頁（lamp-admin.html）上改，不要直接改試算表的狀態或金額，不然錢會對不上。
//   「家戶明細」：每戶的每個人、每盞燈、每項祭改一列。
//   「異動紀錄」（2026-11-29）：每次匯入、更新、作廢、收款、退款都寫一列：時間、動作、戶號、狀態和金額前後。
//   「設定」：A 欄名稱、B 欄值。第一次會自己補上：祭改價錢（空的＝另計）、
//            銀行名稱、銀行代碼、帳號、戶名、信用卡手續費 2.8%、收款條碼圖片網址。轉帳資料請樞理自己填。
//   大燈 3600、小燈 1200 寫在程式裡（LAMP_PRICES），「設定」裡的大燈價錢、小燈價錢不看。

const SHEET = "登記";
const NAMES = "燈的名目";
const SETTINGS = "設定";
const HEADER = ["時間", "姓名", "新信眾", "農曆生日", "地址", "照樞理建議", "登記的燈", "樞理建議的燈", "編號"];
const MAX_PER_SIZE = 6;
const LAMP_NAME_MAX = 20;
const MAX_TRIES = 10; // 密碼連錯 10 次：10 分鐘內不能再試

// 開頭是 = + - @ 的字，試算表會當成公式：前面加 ' 變成一般的字
function cell(value) {
  const text = String(value == null ? "" : value).slice(0, 500);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

// 生日這種字，試算表會自己改成日期（060/01/01 → 1960/01/01）：前面加 ' 一定存成文字（規格 test/household.test.mjs 第 8 點）
function asText(value) {
  const text = String(value == null ? "" : value).slice(0, 500);
  return text ? "'" + text : "";
}

function answer(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function tab(name, firstRow) {
  const book = SpreadsheetApp.getActive();
  const sheet = book.getSheetByName(name) || book.insertSheet(name);
  if (firstRow && sheet.getLastRow() === 0) sheet.appendRow(firstRow);
  return sheet;
}

// 燈的名目：{ big: [...], small: [...] }（空的格子不算）
function readNames() {
  const sheet = tab(NAMES, ["大燈", "小燈"]);
  const rows = sheet.getRange(2, 1, MAX_PER_SIZE, 2).getDisplayValues();
  const column = (i) => rows.map((r) => String(r[i]).trim()).filter(Boolean);
  return { big: column(0), small: column(1) };
}

// 名目不能用 = + - @ 開頭（試算表會當成公式，讀回來也會多一個 '）
function startsLikeFormula(text) {
  return /^[=+\-@]/.test(text);
}

// 樞理改的名目：每種最多 6 個、每個最多 20 字、同一種不能重複、不能像公式；不對：null
function cleanNames(list) {
  const names = (Array.isArray(list) ? list : []).map((t) => String(t == null ? "" : t).trim()).filter(Boolean);
  const ok = names.length <= MAX_PER_SIZE && names.every((t) => t.length <= LAMP_NAME_MAX && !startsLikeFormula(t)) && new Set(names).size === names.length;
  return ok ? names : null;
}

// 現在有的燈，寫成登記頁送來的樣子（「大燈・光明」）
function currentLabels() {
  const names = readNames();
  return names.big.map((n) => "大燈・" + n).concat(names.small.map((n) => "小燈・" + n));
}

function writeNames(big, small) {
  const sheet = tab(NAMES, ["大燈", "小燈"]);
  const rows = [];
  for (let i = 0; i < MAX_PER_SIZE; i++) rows.push([big[i] || "", small[i] || ""]); // cleanNames 已經擋掉像公式的
  sheet.getRange(2, 1, MAX_PER_SIZE, 2).setValues(rows);
}

// 密碼：設定!B1。錯 10 次以後 10 分鐘內都不能試；對了就歸零。回傳 null（對）或錯誤代號。要在鎖裡面呼叫
function passwordProblem(typed) {
  const cache = CacheService.getScriptCache();
  const tries = Number(cache.get("bad-tries") || 0);
  if (tries >= MAX_TRIES) return "locked";
  const saved = String(tab(SETTINGS, ["密碼", ""]).getRange("B1").getDisplayValue()).trim();
  if (!saved) return "no password";
  if (String(typed || "") === saved) {
    cache.remove("bad-tries");
    return null;
  }
  cache.put("bad-tries", String(tries + 1), 600);
  return "password";
}

// 在鎖裡面做（兩個要求同時來，不會算錯次數、不會寫到同一列）
function locked(work) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  LOG_BUFFER = [];
  try {
    const out = work();
    flushLogs();
    return out;
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  if (e && e.parameter && e.parameter.action === "lamps") {
    const names = readNames();
    return answer({ ok: true, big: names.big, small: names.small });
  }
  if (e && e.parameter && e.parameter.action === "household") return getHousehold(e.parameter.id);
  const celebration = typeof celebrationGet === "function" ? celebrationGet(e && e.parameter) : null; // 堂慶（tools/celebration-sheet.gs）
  if (celebration) return celebration;
  return answer({ ok: false, error: "unknown" });
}

function doPost(e) {
  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return answer({ ok: false, error: "bad json" });
  }
  const action = data.action;
  if (action === "login") return login(data);
  if (action === "setLamps") return setLamps(data);
  if (action === "register") return register(data);
  if (action === "importHouseholds") return importHouseholds(data);
  if (action === "listHouseholds") return listHouseholds(data);
  if (action === "markPaid") return markPaid(data);
  if (action === "confirmHousehold") return confirmHousehold(data);
  if (action === "reportPayment") return reportPayment(data);
  if (action === "voidHousehold") return voidHousehold(data);
  if (action === "unvoidHousehold") return unvoidHousehold(data);
  if (action === "voidAll") return voidAll(data);
  if (action === "refundHousehold") return refundHousehold(data);
  if (action === "sourceRows") return sourceRows(data);
  const celebration = typeof celebrationAction === "function" ? celebrationAction(data) : null; // 堂慶（tools/celebration-sheet.gs）
  if (celebration) return celebration;
  const asset = typeof assetAction === "function" ? assetAction(data) : null; // 素材後台（tools/asset-sheet.gs）
  if (asset) return asset;
  return answer({ ok: false, error: "unknown" });
}

// ── 一戶一個連結（2026-11-26） ──
const HOMES = "家戶";
// 編號：連結用的亂碼（信眾看不到別戶）；戶號：樞理用的 H001（一戶一個、永遠不改）
// 新的欄位只能加在最後面（已經在用的試算表，舊欄位的位置不能動）
const HOME_HEADER = ["編號", "戶號", "戶名", "地址", "人數", "光明燈合計", "祭改合計", "應付金額", "狀態", "確認時間", "付款方式", "帳號末五碼", "回報付款時間", "已收款金額", "收款時間", "備註", "建立時間", "作廢時間", "最後一筆收款", "資料版本"];
const LINES = "家戶明細";
const LINE_HEADER = ["編號", "順序", "姓名", "生日", "時辰", "生肖", "地址", "類別", "項目", "大小", "金額", "uid"];
// <shared-rules> 規格 test/household.test.mjs 第 10 點。js/household.js 和 tools/lamp-sheet.gs 各有一份，要一字不差（測試會比對）
const STATUS = { pending: "待確認", confirmed: "已確認", reported: "已回報付款", paid: "已付款", refund: "待退款", voided: "已作廢" };
// home：{ total 應付, paid 已收, lastReceived 最後一筆收款（改回未收只扣這筆）, voided 作廢了沒, version 資料版本, status, last5 }
// 狀態照錢算：作廢的看還有沒有錢要退；沒作廢的，多收要退、剛好收齊是已付款、還欠錢就照流程（待確認→已確認→已回報付款）
function settle(home, flow) {
  if (home.voided) return home.paid > 0 ? STATUS.refund : STATUS.voided;
  const due = home.total - home.paid;
  if (due < 0) return STATUS.refund;
  if (due === 0 && home.paid > 0) return STATUS.paid;
  return flow;
}
function amountDue(home) {
  return home.voided ? 0 : Math.max(home.total - home.paid, 0);
}
function refundDue(home) {
  return home.voided ? home.paid : Math.max(home.paid - home.total, 0);
}
function withStatus(next, flow) {
  return Object.assign({}, next, { status: settle(next, flow) });
}
// 信眾回報轉帳、樞理還沒對帳：錢在路上，不能改、不能作廢
function canUpdate(home) {
  return home.status !== STATUS.reported;
}
function canVoidInBatch(home) {
  return !home.voided && home.paid === 0 && home.status !== STATUS.reported;
}
// 資料換新：版本 +1（信眾手上的舊畫面按同意會被擋）；還欠錢就要再按一次同意，上一次的末五碼清掉
function afterUpdate(home, total) {
  const next = withStatus(Object.assign({}, home, { total: total, voided: false, version: (home.version || 0) + 1 }), STATUS.pending);
  return next.status === STATUS.pending ? Object.assign(next, { last5: "", method: "" }) : next;
}
function afterVoid(home) {
  if (home.voided || home.status === STATUS.reported) return null;
  return withStatus(Object.assign({}, home, { voided: true }), home.status);
}
function afterUnvoid(home) {
  if (!home.voided) return null;
  return withStatus(Object.assign({}, home, { voided: false }), STATUS.pending);
}
// seen：樞理畫面上寫的金額。跟現在欠的不一樣（別人剛改過）就不收，請他重新整理
function afterReceive(home, seen) {
  const due = amountDue(home);
  if (due === 0 || seen !== due) return null;
  return withStatus(Object.assign({}, home, { paid: home.paid + due, lastReceived: due }), home.status);
}
// 改回未收：只扣掉最後一筆收款，已收不會變多；退過款就不能改回（lastReceived 已經清掉）
function afterUnreceive(home) {
  if (home.status !== STATUS.paid || !(home.lastReceived > 0)) return null;
  const next = Object.assign({}, home, { paid: Math.max(home.paid - home.lastReceived, 0), lastReceived: 0 });
  return withStatus(next, home.last5 ? STATUS.reported : STATUS.pending);
}
function afterRefund(home, seen) {
  const back = refundDue(home);
  if (home.status !== STATUS.refund || seen !== back) return null;
  return withStatus(Object.assign({}, home, { paid: home.paid - back, lastReceived: 0 }), STATUS.pending);
}
function afterConfirm(home) {
  if (home.voided) return null;
  return home.status === STATUS.pending ? Object.assign({}, home, { status: STATUS.confirmed }) : home;
}
// 還沒同意、不用付錢（應付 0）、作廢的不能回報；已付款、待退款的不動
function afterReport(home, last5) {
  if (home.voided || home.status === STATUS.pending || amountDue(home) === 0) return null;
  if (home.status !== STATUS.confirmed && home.status !== STATUS.reported) return home;
  return Object.assign({}, home, { status: STATUS.reported, method: "轉帳", last5: last5 });
}
// </shared-rules>
const CHANGES = "異動紀錄";
const CHANGE_HEADER = ["時間", "動作", "戶號", "編號", "狀態（前）", "狀態（後）", "應付（前）", "應付（後）", "已收（前）", "已收（後）", "備註"];
const SIZE_NAMES = { big: "大燈", small: "小燈" };
// 寫死（使用者 2026-12-05：小燈「改成 1200」），跟 js/household.js 的 DEFAULT_PRICES 一樣（test/source-sheet.test.mjs 11i、13a）
const LAMP_PRICES = { big: 3600, small: 1200 };
const COL = {}; // 「家戶」每一欄是第幾欄（1 開始）
HOME_HEADER.forEach((h, i) => (COL[h] = i + 1));
// 設定分頁：A 欄名稱、B 欄值。沒有的自己補上（B1 原本就是密碼）
const SETTING_DEFAULTS = [
  ["密碼", ""],
  ["祭改價錢", ""],
  ["銀行名稱", ""],
  ["銀行代碼", ""],
  ["帳號", ""],
  ["戶名", ""],
  ["信用卡手續費", "2.8%"],
  ["收款條碼圖片網址", ""],
  ["素材密碼", ""] // 素材後台（tools/asset-sheet.gs）用，跟上面的密碼分開
];

function readSettings() {
  const sheet = tab(SETTINGS, ["密碼", ""]);
  const last = Math.max(sheet.getLastRow(), 1);
  const rows = sheet.getRange(1, 1, last, 2).getDisplayValues();
  const map = {};
  rows.forEach((r) => (map[String(r[0]).trim()] = String(r[1]).trim()));
  const missing = SETTING_DEFAULTS.filter((d) => !(d[0] in map));
  if (missing.length) {
    sheet.getRange(last + 1, 1, missing.length, 2).setValues(missing);
    missing.forEach((d) => (map[d[0]] = String(d[1])));
  }
  return map;
}

const toNumber = (v) => {
  const n = Number(String(v || "").replace(/[^\d.]/g, ""));
  return isFinite(n) && n > 0 ? Math.round(n) : 0;
};

function prices(s) {
  const fee = Number(String(s["信用卡手續費"] || "").replace(/[^\d.]/g, ""));
  return { big: LAMP_PRICES.big, small: LAMP_PRICES.small, jigai: toNumber(s["祭改價錢"]), cardFee: isFinite(fee) ? fee / 100 : 0.028 };
}

// 給信眾看的付款資料（密碼不給）
function publicSettings(s) {
  return {
    prices: prices(s),
    bank: { name: s["銀行名稱"] || "", code: s["銀行代碼"] || "", account: s["帳號"] || "", holder: s["戶名"] || "" },
    qr: /^https:\/\//.test(s["收款條碼圖片網址"] || "") ? s["收款條碼圖片網址"] : ""
  };
}

function homesSheet() {
  const sheet = tab(HOMES, HOME_HEADER);
  // 舊的試算表少了後來加的欄位：補上標題
  if (sheet.getLastColumn() < HOME_HEADER.length) sheet.getRange(1, 1, 1, HOME_HEADER.length).setValues([HOME_HEADER]);
  // 狀態欄的下拉選單（狀態多了待退款、已作廢就換新的）
  const range = sheet.getRange(2, COL["狀態"], sheet.getMaxRows() - 1, 1);
  const want = Object.keys(STATUS).map((k) => STATUS[k]);
  const rule = range.getDataValidation();
  const have = rule ? rule.getCriteriaValues()[0] : [];
  if (!rule || have.length !== want.length) {
    range.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(want, true).build());
  }
  return sheet;
}

// 找某一戶在第幾列；沒有：0
function homeRow(sheet, id) {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(String(id || ""))) return 0;
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  const hit = sheet.getRange(2, 1, last - 1, 1).createTextFinder(String(id)).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : 0;
}

function homeFromRow(sheet, row) {
  return homeFromValues(sheet.getRange(row, 1, 1, HOME_HEADER.length).getDisplayValues()[0]);
}

function homeFromValues(v) {
  const get = (h) => v[COL[h] - 1];
  return {
    id: get("編號"),
    hid: get("戶號"),
    name: get("戶名"),
    address: get("地址"),
    people: Number(get("人數")) || 0,
    total: toNumber(get("應付金額")),
    status: get("狀態") || STATUS.pending,
    paid: toNumber(get("已收款金額")),
    lastReceived: toNumber(get("最後一筆收款")),
    version: Number(get("資料版本")) || 1,
    voided: !!get("作廢時間"),
    method: get("付款方式"),
    last5: get("帳號末五碼"),
    reportedAt: get("回報付款時間"),
    paidAt: get("收款時間")
  };
}

// 狀態和錢寫回去（作廢時間：剛作廢記現在、取消作廢清掉）
function saveState(sheet, row, before, next) {
  sheet.getRange(row, COL["狀態"]).setValue(next.status);
  sheet.getRange(row, COL["已收款金額"]).setValue(next.paid || "");
  sheet.getRange(row, COL["最後一筆收款"]).setValue(next.lastReceived || "");
  sheet.getRange(row, COL["資料版本"]).setValue(next.version || 1);
  if (next.voided !== before.voided) sheet.getRange(row, COL["作廢時間"]).setValue(next.voided ? new Date() : "");
  // 補差額：上一次的末五碼清掉（舊的轉帳不會被誤認成補款）
  if (next.last5 !== before.last5 && !next.last5) {
    sheet.getRange(row, COL["帳號末五碼"], 1, 1).setValue("");
    sheet.getRange(row, COL["付款方式"]).setValue("");
    sheet.getRange(row, COL["回報付款時間"]).setValue("");
  }
}

// 異動紀錄：先收起來，locked() 做完時一次寫進去（500 戶不用寫 500 次，佔鎖比較短）。before 是 null：新建的
let LOG_BUFFER = [];
function logChange(action, before, after, note) {
  const b = before || {};
  LOG_BUFFER.push([new Date(), action, after.hid || b.hid || "", after.id || b.id || "", b.status || "", after.status || "", before ? b.total : "", after.total, before ? b.paid || 0 : "", after.paid || 0, cell(note || "")]);
}

function flushLogs() {
  if (!LOG_BUFFER.length) return;
  const sheet = tab(CHANGES, CHANGE_HEADER);
  sheet.getRange(sheet.getLastRow() + 1, 1, LOG_BUFFER.length, CHANGE_HEADER.length).setValues(LOG_BUFFER);
  LOG_BUFFER = [];
}

// 改一戶的狀態：rule 是 shared-rules 的 afterXxx（回傳 null = 現在不能這樣做）。
// extra：另外要寫的欄位（時間、末五碼）。沒變就不寫、不記
function changeHome(data, opts) {
  return locked(() => {
    if (opts.password) {
      const problem = passwordProblem(data.password);
      if (problem) return answer({ ok: false, error: problem });
    }
    const sheet = homesSheet();
    const row = homeRow(sheet, data.id);
    if (!row) return answer({ ok: false, error: "not found" });
    const before = homeFromRow(sheet, row);
    // 信眾送來他看到的資料版本：樞理剛更新過就擋下來，信眾頁會重新讀（舊的網頁沒送版本：不檢查）
    if (opts.checkVersion && data.version !== undefined && Number(data.version) !== before.version) return answer({ ok: false, error: "changed" });
    const next = opts.rule(before);
    if (!next) return answer({ ok: false, error: before.voided ? "voided" : opts.error || "state" });
    const changed = next.status !== before.status || next.paid !== before.paid || next.voided !== before.voided || next.last5 !== before.last5;
    if (changed) {
      saveState(sheet, row, before, next);
      if (opts.extra) opts.extra(sheet, row, before, next);
      logChange(opts.action, before, next, opts.note ? opts.note(before, next) : "");
      SpreadsheetApp.flush();
    }
    return answer({ ok: true, household: homeFromRow(sheet, row) });
  });
}

function getHousehold(id) {
  const sheet = homesSheet();
  const row = homeRow(sheet, id);
  if (!row) return answer({ ok: false, error: "not found" });
  const home = homeFromRow(sheet, row);
  const lines = tab(LINES, LINE_HEADER);
  const last = lines.getLastRow();
  const people = [];
  if (last > 1) {
    const all = lines.getRange(2, 1, last - 1, LINE_HEADER.length).getDisplayValues();
    all
      .filter((r) => r[0] === home.id)
      .sort((a, b) => Number(a[1]) - Number(b[1]))
      .forEach((r) => {
        let p = people.find((x) => x.name === r[2]);
        if (!p) {
          p = { name: r[2], birth: r[3], hour: r[4], zodiac: r[5], address: r[6], lamps: [], jigai: [] };
          people.push(p);
        }
        if (r[7] === "祭改") p.jigai.push(r[8]);
        else p.lamps.push({ name: r[8], size: r[9] === "小燈" ? "small" : "big" });
      });
  }
  home.people = people;
  return answer({ ok: true, household: home, settings: publicSettings(readSettings()) });
}

// 樞理匯入（要密碼）：每戶給一個隨機編號，錢在這裡重算（不信網頁送來的金額）
// 戶號建過的：整戶換新（編號＝連結不變），狀態照錢重算（付過款又變多 → 待確認、補差額；變少 → 待退款；作廢過 → 恢復）；
// 信眾回報轉帳、還沒對帳的（錢在路上）跳過。規格 test/household.test.mjs 第 9、10 點
function importHouseholds(data) {
  const homes = Array.isArray(data.households) ? data.households : [];
  if (!homes.length || homes.length > 500) return answer({ ok: false, error: "invalid" });
  return locked(() => {
    const problem = passwordProblem(data.password);
    if (problem) return answer({ ok: false, error: problem });
    const p = prices(readSettings());
    // 戶號：有填就要是 H001 這種；同一批不能重複
    const hids = homes.map((h) => String(h.hid || "").trim().toUpperCase());
    if (hids.some((x) => x && !/^H\d{3,}$/.test(x))) return answer({ ok: false, error: "invalid" });
    if (new Set(hids.filter(Boolean)).size !== hids.filter(Boolean).length) return answer({ ok: false, error: "invalid" });
    const homeSheet = homesSheet();
    const lastNow = homeSheet.getLastRow();
    const existing = lastNow > 1 ? homeSheet.getRange(2, 1, lastNow - 1, HOME_HEADER.length).getDisplayValues() : [];
    const rowOfHid = {};
    existing.forEach((v, i) => {
      if (v[COL["戶號"] - 1]) rowOfHid[v[COL["戶號"] - 1]] = i + 2;
    });
    const homeRows = [];
    const lineRows = [];
    const changes = [];
    const made = [];
    const updated = [];
    const skipped = [];
    const now = new Date();
    for (let k = 0; k < homes.length; k++) {
      const h = homes[k];
      const hid = hids[k];
      const people = (Array.isArray(h.people) ? h.people : []).slice(0, 60);
      if (!people.length) return answer({ ok: false, error: "invalid" });
      const at = hid ? rowOfHid[hid] || 0 : 0;
      const old = at ? homeFromValues(existing[at - 2]) : null;
      if (old && !canUpdate(old)) {
        skipped.push(hid);
        continue;
      }
      const id = old ? old.id : Utilities.getUuid().replace(/-/g, "").slice(0, 20);
      const built = homeLines(id, people, p);
      if (!built) return answer({ ok: false, error: "size" });
      const lampSum = built.lampSum;
      const jigaiSum = built.jigaiSum;
      built.rows.forEach((r) => lineRows.push(r));
      const name = String(h.name || people[0].name || "").slice(0, 40);
      const address = String(h.address || "").slice(0, 120);
      if (old) {
        changes.push({ row: at, id: id, old: old, next: Object.assign(afterUpdate(old, lampSum + jigaiSum), { name: name }), values: [cell(name), cell(address), people.length, lampSum, jigaiSum, lampSum + jigaiSum] });
        updated.push({ id: id, hid: hid, name: name });
        continue;
      }
      const row = HOME_HEADER.map(() => "");
      row[COL["編號"] - 1] = id;
      row[COL["戶號"] - 1] = hid;
      row[COL["戶名"] - 1] = cell(name);
      row[COL["地址"] - 1] = cell(address);
      row[COL["人數"] - 1] = people.length;
      row[COL["光明燈合計"] - 1] = lampSum;
      row[COL["祭改合計"] - 1] = jigaiSum;
      row[COL["應付金額"] - 1] = lampSum + jigaiSum;
      row[COL["狀態"] - 1] = STATUS.pending;
      row[COL["建立時間"] - 1] = now;
      row[COL["資料版本"] - 1] = 1;
      homeRows.push(row);
      made.push({ id: id, hid: hid, name: name, total: lampSum + jigaiSum, status: STATUS.pending, paid: 0 });
    }
    // 全部檢查完才寫（資料有錯就一筆都不改）。寫的順序：先加新明細 → 再刪舊明細 → 最後才改家戶，
    // 中途被 Google 中斷時，家戶還是舊的金額和狀態（不會變成新金額配上空的明細）
    const lines = linesSheet();
    const oldLineRows = lineRowsOf(lines, changes.map((c) => c.id));
    if (lineRows.length) lines.getRange(lines.getLastRow() + 1, 1, lineRows.length, LINE_HEADER.length).setValues(lineRows);
    deleteRowNumbers(lines, oldLineRows);
    for (const c of changes) {
      homeSheet.getRange(c.row, COL["戶名"], 1, 6).setValues([c.values]);
      saveState(homeSheet, c.row, c.old, c.next);
      if (c.next.status === STATUS.pending) homeSheet.getRange(c.row, COL["確認時間"]).setValue(""); // 信眾要再按一次同意
      logChange("匯入更新", c.old, c.next, "");
    }
    if (homeRows.length) homeSheet.getRange(homeSheet.getLastRow() + 1, 1, homeRows.length, HOME_HEADER.length).setValues(homeRows);
    made.forEach((m) => logChange("匯入新增", null, m, ""));
    SpreadsheetApp.flush();
    return answer({ ok: true, made: made.map((m) => ({ id: m.id, hid: m.hid, name: m.name })), updated: updated, skipped: skipped });
  });
}

// 一戶的明細（每個人、每盞燈、每項祭改一列）和金額；有燈沒選大小：null
function homeLines(id, people, p) {
  const rows = [];
  let lampSum = 0;
  let jigaiSum = 0;
  let order = 0;
  for (const person of people) {
    const base = [cell(String(person.name || "").slice(0, 40)), asText(String(person.birth || "").slice(0, 40)), cell(String(person.hour || "").slice(0, 20)), cell(String(person.zodiac || "").slice(0, 10)), cell(String(person.address || "").slice(0, 120))];
    const uid = cell(String(person.uid || "").slice(0, 20));
    for (const l of (Array.isArray(person.lamps) ? person.lamps : []).slice(0, 60)) {
      if (!SIZE_NAMES[l.size]) return null;
      lampSum += p[l.size];
      rows.push([id, ++order].concat(base, ["光明燈", cell(String(l.name || "").slice(0, 20)), SIZE_NAMES[l.size], p[l.size], uid]));
    }
    for (const j of (Array.isArray(person.jigai) ? person.jigai : []).slice(0, 60)) {
      jigaiSum += p.jigai;
      rows.push([id, ++order].concat(base, ["祭改", cell(String(j || "").slice(0, 20)), "", p.jigai || "另計", uid]));
    }
  }
  return { rows: rows, lampSum: lampSum, jigaiSum: jigaiSum };
}

// 舊的試算表少了後來加的 uid 欄：補上標題
function linesSheet() {
  const sheet = tab(LINES, LINE_HEADER);
  if (sheet.getLastColumn() < LINE_HEADER.length) sheet.getRange(1, 1, 1, LINE_HEADER.length).setValues([LINE_HEADER]);
  return sheet;
}

// 資料來源（test/source-sheet.test.mjs 11e，要密碼）：系統以外的分頁照畫面上看到的字整張給管理頁，管理頁用匯入 Excel 的同一套規則讀
const SYSTEM_TABS = [SHEET, NAMES, SETTINGS, HOMES, LINES, CHANGES, "堂慶場次", "堂慶邀請"];
const SOURCE_MAX_ROWS = 5000;
const SOURCE_MAX_COLS = 30;
function sourceRows(data) {
  return locked(() => {
    const problem = passwordProblem(data.password);
    if (problem) return answer({ ok: false, error: problem });
    const sheets = SpreadsheetApp.getActive()
      .getSheets()
      .filter((s) => SYSTEM_TABS.indexOf(s.getName()) < 0)
      .map((s) => {
        const rows = Math.min(Math.max(s.getLastRow(), 1), SOURCE_MAX_ROWS);
        const cols = Math.min(Math.max(s.getLastColumn(), 1), SOURCE_MAX_COLS);
        return { name: s.getName(), rows: s.getRange(1, 1, rows, cols).getDisplayValues() };
      });
    return answer({ ok: true, sheets: sheets });
  });
}

// 「家戶明細」裡這些編號的列在第幾列（要在加新明細之前找，新加的同編號列才不會被刪）
function lineRowsOf(lines, ids) {
  const last = lines.getLastRow();
  if (last < 2 || !ids.length) return [];
  const col = lines.getRange(2, 1, last - 1, 1).getDisplayValues();
  const rows = [];
  col.forEach((r, i) => {
    if (ids.indexOf(r[0]) >= 0) rows.push(i + 2);
  });
  return rows;
}

// 從下面往上刪，連在一起的一次刪（上面的列號才不會跑掉）
function deleteRowNumbers(sheet, rows) {
  for (let i = rows.length - 1; i >= 0; ) {
    let j = i;
    while (j > 0 && rows[j - 1] === rows[j] - 1) j--;
    sheet.deleteRows(rows[j], i - j + 1);
    i = j - 1;
  }
}

// 樞理看全部的戶（要密碼）。管理頁登入只問這一次，所以順便給燈的名目（test/source-sheet.test.mjs 12a）。
// 用 tab 不用 homesSheet：下拉選單整欄檢查很慢，寫入的時候才做
function listHouseholds(data) {
  return locked(() => {
    const problem = passwordProblem(data.password);
    if (problem) return answer({ ok: false, error: problem });
    const sheet = tab(HOMES, HOME_HEADER);
    const last = sheet.getLastRow();
    const rows = last > 1 ? sheet.getRange(2, 1, last - 1, HOME_HEADER.length).getDisplayValues() : [];
    return answer({ ok: true, households: rows.map(homeFromValues).filter((h) => h.id), prices: prices(readSettings()), catalog: readNames() });
  });
}

// 樞理對好帳：收到欠的錢（paid: true）；改回去（paid: false：回到收這筆之前收過的金額）
function markPaid(data) {
  const receive = data.paid === true;
  return changeHome(data, {
    password: true,
    action: receive ? "已收到款項" : "改回未收",
    rule: receive ? (h) => afterReceive(h, Number(data.seen)) : afterUnreceive,
    extra: (sheet, row) => sheet.getRange(row, COL["收款時間"]).setValue(receive ? new Date() : ""),
    note: (b, n) => (receive ? "收 " : "扣回 ") + Math.abs(n.paid - b.paid)
  });
}

function voidHousehold(data) {
  return changeHome(data, { password: true, action: "作廢", rule: afterVoid });
}

function unvoidHousehold(data) {
  return changeHome(data, { password: true, action: "取消作廢", rule: afterUnvoid });
}

function refundHousehold(data) {
  return changeHome(data, { password: true, action: "已退款", rule: (h) => afterRefund(h, Number(data.seen)), note: (b) => "退 " + refundDue(b) });
}

// 全部作廢：收過錢、錢在路上的不動（要一戶一戶處理）
function voidAll(data) {
  return locked(() => {
    const problem = passwordProblem(data.password);
    if (problem) return answer({ ok: false, error: problem });
    const sheet = homesSheet();
    const last = sheet.getLastRow();
    const rows = last > 1 ? sheet.getRange(2, 1, last - 1, HOME_HEADER.length).getDisplayValues() : [];
    const voided = [];
    const kept = [];
    rows.forEach((v, i) => {
      const before = homeFromValues(v);
      if (!before.id) return;
      if (!canVoidInBatch(before)) {
        if (!before.voided) kept.push(before.hid || before.id);
        return;
      }
      const next = afterVoid(before);
      saveState(sheet, i + 2, before, next);
      logChange("全部作廢", before, next, "");
      voided.push(before.hid || before.id);
    });
    SpreadsheetApp.flush();
    return answer({ ok: true, voided: voided, kept: kept });
  });
}

// 信眾按「資料正確，我同意」：待確認 → 已確認（作廢的不行）
function confirmHousehold(data) {
  return changeHome(data, {
    action: "信眾同意",
    checkVersion: true,
    rule: afterConfirm,
    extra: (sheet, row) => sheet.getRange(row, COL["確認時間"]).setValue(new Date())
  });
}

// 信眾轉帳後回報末五碼：已確認 → 已回報付款（還沒同意、作廢的不行；已付款、待退款的不動）
function reportPayment(data) {
  const last5 = String(data.last5 || "");
  if (!/^\d{5}$/.test(last5)) return answer({ ok: false, error: "last5" });
  return changeHome(data, {
    action: "信眾回報轉帳",
    error: "not confirmed",
    checkVersion: true,
    rule: (h) => afterReport(h, last5),
    extra: (sheet, row) => {
      sheet.getRange(row, COL["付款方式"]).setValue("轉帳");
      sheet.getRange(row, COL["帳號末五碼"]).setValue("'" + last5);
      sheet.getRange(row, COL["回報付款時間"]).setValue(new Date());
    },
    note: () => "末五碼 " + last5
  });
}

function login(data) {
  return locked(() => {
    const problem = passwordProblem(data.password);
    return answer(problem ? { ok: false, error: problem } : { ok: true });
  });
}

function setLamps(data) {
  const big = cleanNames(data.big);
  const small = cleanNames(data.small);
  return locked(() => {
    const problem = passwordProblem(data.password);
    if (problem) return answer({ ok: false, error: problem });
    if (!big || !small) return answer({ ok: false, error: "invalid" });
    writeNames(big, small);
    SpreadsheetApp.flush();
    return answer({ ok: true });
  });
}

function register(entry) {
  const lamps = Array.isArray(entry.lamps) ? entry.lamps : [];
  const suggested = Array.isArray(entry.suggested) ? entry.suggested : [];
  const id = String(entry.id || "").slice(0, 64);
  const name = String(entry.name || "").trim().slice(0, 40);
  if (!name || !lamps.length || !id) return answer({ ok: false, error: "missing" });
  if (lamps.length > 20 || suggested.length > 20) return answer({ ok: false, error: "too many" });
  const tidy = (list) => list.map((t) => String(t).slice(0, 40)).join("、");

  const lock = LockService.getScriptLock(); // 兩個人同時登記，不會寫到同一列
  lock.waitLock(10000);
  try {
    const sheet = tab(SHEET, HEADER);
    // 同一個編號已經寫過（網路不穩又按了一次）：不再多一列（查整欄）
    const last = sheet.getLastRow();
    if (last > 1 && sheet.getRange(2, HEADER.length, last - 1, 1).createTextFinder(id).matchEntireCell(true).findNext()) {
      return answer({ ok: true, repeat: true });
    }
    // 登記的燈現在還有沒有（樞理剛好改了名目）：沒有就請他重新整理
    const now = currentLabels();
    if (!lamps.every((t) => now.indexOf(String(t)) >= 0)) return answer({ ok: false, error: "names changed" });
    const newcomer = entry.newcomer === true;
    const birth = newcomer ? String(entry.birth || "").slice(0, 40) : "";
    const address = newcomer ? String(entry.address || "").trim().slice(0, 120) : "";
    sheet.appendRow([new Date(), cell(name), newcomer ? "是" : "否", cell(birth), cell(address), entry.followed === true ? "是" : "否", cell(tidy(lamps)), cell(tidy(suggested)), cell(id)]);
    SpreadsheetApp.flush(); // 寫好了才放開鎖
    return answer({ ok: true });
  } finally {
    lock.releaseLock();
  }
}
