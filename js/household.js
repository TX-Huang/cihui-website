// 光明燈「一戶一個連結」：Excel 匯入、分戶、算錢。只有計算（方便測試），規格在 test/household.test.mjs。
// 畫面：樞理用 lamp-admin.html（js/lamp-admin-view.js）、信眾用 household.html（js/household-view.js）；
// 讀寫試算表在 js/lamp-store.js、tools/lamp-sheet.gs。
//
// 2026-11-26 使用者：「Excel 匯入信眾與家戶資料 → 系統自動建立各戶登記資料 → 產生專屬登記與付款連結 →
// 信眾核對資料是否正確，點選確認即為同意 → 選擇支付方式並付款 → 核對款項並更新登記狀態」；
// 大燈 3600、小燈 1200（見下面「價錢」）；一戶一個連結；先做轉帳，綠界之後接；祭改「功能可以先做好」。
// Excel 一列一盞燈；一家人「每列都寫地址，同地址就是一家，甚至有的地址不一樣，只有順序排在一起」
// → 系統先猜（地址換了 = 下一戶），樞理在匯入畫面上自己合併、分開。
// 2026-11-26 拿到實際資料以後：
// - 戶號（使用者：「用 H001」）：一戶一個、永遠不改、不重複用，新的一戶往後加。Excel 有「戶號」欄就照戶號分戶（不用猜）。
//   戶號只給樞理用；信眾的連結還是另外一串亂碼（H001 太好猜）。
// - 價錢：大燈 3600、小燈 1200（2026-12-04 曾改 1800，2026-12-05 新試算表寫 1200，使用者：「改成 1200」）。同一個名目（例如身體健康）有時大有時小 → 大小照每一列的「金額」，不照名目。
// - 實際的 Excel 第一欄是「輔助A」（名字＋數字），名字在後面那個沒有標題的欄。

// 大燈、小燈的價錢寫死（使用者 2026-12-05：小燈「改成 1200」，test/source-sheet.test.mjs 11i、13a）；
// jigai 0：祭改另計（不算進這次的錢），祭改價錢還是看試算表「設定」
export const DEFAULT_PRICES = { big: 3600, small: 1200, jigai: 0 };
export const HID_RE = /^H\d{3,}$/; // 戶號：H001、H002…
export const CARD_FEE_RATE = 0.028; // 信用卡：金流頁面上加 2.8%
export const SIZE_NAMES = { big: "大燈", small: "小燈" };
export const MAX_HOUSEHOLDS = 500; // 一次匯入最多幾戶
export const MAX_LINES = 60; // 一戶最多幾列（人×燈）

// Excel 標題 → 欄位（標題裡的空白不算：「生 日」「地　址」也認得）
const HEADERS = [
  ["uid", /^uid$/i],
  ["hid", /^戶號$/],
  ["name", /姓名|名字|信眾|戶名/],
  ["birth", /生日|出生/],
  ["hour", /時辰/],
  ["lamp", /光明燈|燈/],
  ["zodiac", /生肖/],
  ["jigai", /祭改/],
  ["address", /地址/],
  ["amount", /^金額$/]
];

const text = (v) => String(v ?? "").replace(/ /g, " ").trim();
const squeeze = (v) => text(v).replace(/\s+/g, "");
// 試算表公式算錯時顯示的字當空白（test/source-sheet.test.mjs 13b）
const SHEET_ERROR = /^#(VALUE!|REF!|N\/A|DIV\/0!|NAME\?|NUM!|NULL!|ERROR!)$/;
const cell = (v) => (SHEET_ERROR.test(text(v)) ? "" : text(v));

// 找標題那一列（前 15 列裡第一個像標題的）：{ at: 第幾列, cols: { name: 0, lamp: 3, … } }；找不到：null
export function findHeader(rows) {
  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const cells = (rows[r] ?? []).map(squeeze);
    if (!cells.some((c) => /地址|光明燈/.test(c))) continue;
    const cols = {};
    cells.forEach((c, i) => {
      if (!c) return;
      const hit = HEADERS.find(([key, re]) => !(key in cols) && re.test(c));
      if (hit) cols[hit[0]] = i;
    });
    // 最上面的大標題（「115年光明燈名冊」）不算：標題列要有燈或祭改，再加至少兩個認得的欄
    if (!("lamp" in cols) && !("jigai" in cols)) continue;
    if (Object.keys(cols).length < 3) continue;
    // 名字那欄常常沒有標題：用燈那欄前面第一個「沒有標題」的欄（截圖是 A 欄；實際檔案 A 欄是「輔助A」、名字在 B 欄）
    if (!("name" in cols)) {
      const before = cols.lamp ?? cols.jigai;
      const blank = cells.findIndex((c, i) => i < before && !c);
      cols.name = blank >= 0 ? blank : 0;
    }
    return { at: r, cols };
  }
  return null;
}

// uid（test/source-sheet.test.mjs 11a）：H00101 = 戶號 H001 + 第 01 個人。格式不對就原樣當戶號，匯入前 checkImport 會擋
const UID_RE = /^H\d{5,}$/;
export const hidOfUid = (uid) => (UID_RE.test(uid) ? uid.slice(0, -2) : uid);

// 時辰只寫一個字（11c）：巳 → 巳時、吉 → 吉時；看不懂的照原樣
const BRANCHES = "子丑寅卯辰巳午未申酉戌亥吉";
export const fullHour = (h) => (h.length === 1 && BRANCHES.includes(h) ? `${h}時` : h);

const splitItems = (v) =>
  text(v)
    .split(/[、,，;；\n]+/)
    .map((t) => t.trim())
    .filter(Boolean);

const toAmount = (v) => {
  const n = Number(text(v).replace(/[^\d.]/g, ""));
  return text(v) && Number.isFinite(n) ? Math.round(n) : null;
};

// Excel 的每一列 → 一筆（一個人的一列）。名字空白：跟上一列同一個人（一盞燈一列，第二列以後常常不寫名字）。
// 完全空白、沒有燈也沒有祭改的列：跳過。回傳 { records, error }
export function readRows(rows) {
  const header = findHeader(rows);
  if (!header) return { records: [], error: "header" };
  const { at, cols } = header;
  // 「0」當作空白（實際檔案公司的生日、時辰是公式算出來的 0，Excel 上看起來是空的）
  const get = (row, key) => {
    const v = key in cols ? cell(row[cols[key]]) : "";
    return v === "0" ? "" : v;
  };
  const records = [];
  let last = null;
  for (let r = at + 1; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const lamps = splitItems(get(row, "lamp"));
    const jigai = splitItems(get(row, "jigai"));
    let name = get(row, "name");
    if (!lamps.length && !jigai.length) {
      continue; // 小計列、空白列
    }
    const continued = !name && last !== null;
    if (!name && !last) continue; // 第一筆就沒有名字：不知道是誰，跳過
    if (continued) name = last.name;
    const uid = (get(row, "uid") || (continued ? last.uid : "")).toUpperCase();
    const record = {
      row: r + 1, // Excel 上看到的列號
      uid,
      hid: uid ? hidOfUid(uid) : (get(row, "hid") || (continued ? last.hid : "")).toUpperCase(),
      name: name.slice(0, 40),
      birth: get(row, "birth") || (continued ? last.birth : ""),
      hour: fullHour(get(row, "hour") || (continued ? last.hour : "")),
      zodiac: get(row, "zodiac") || (continued ? last.zodiac : ""),
      address: (get(row, "address") || (continued ? last.address : "")).slice(0, 120),
      lamps: lamps.map((t) => t.slice(0, 20)),
      jigai: jigai.map((t) => t.slice(0, 20)),
      amount: toAmount(get(row, "amount")),
      continued
    };
    records.push(record);
    last = record;
  }
  return { records, error: records.length ? null : "empty" };
}

const sameAddress = (a, b) => squeeze(a).replace(/臺/g, "台") === squeeze(b).replace(/臺/g, "台");

// 看起來是公司、店家（不是人）
export const isCompany = (name) => /公司|有限|企業社|行$|研坊|美容坊|事務所|調理所|造型|KTV|學院|中心|總部|店$|JWT/.test(String(name ?? ""));

// Excel 有沒有填戶號（有任何一列有就算）
export const hasHids = (records) => records.some((r) => r.hid);

// 先猜哪裡是新的一戶：breaks[i] = true 表示第 i 筆是新的一戶的開頭。
// 有戶號：戶號換了就是下一戶。沒有戶號：同一個人（名字空白接著寫、或跟上一筆同名）不會被分開；地址換了才算下一戶。樞理之後可以自己改
export function guessBreaks(records) {
  const byHid = hasHids(records);
  return records.map((r, i) => {
    if (i === 0) return true;
    const prev = records[i - 1];
    if (byHid) return r.hid !== prev.hid;
    if (r.continued || r.name === prev.name) return false;
    return !sameAddress(r.address, prev.address);
  });
}

// 這盞燈是大燈還是小燈：先看 Excel 的金額（3600 大、1200 小；實際資料同一個名目有大有小）；
// 沒寫金額 → 照燈的名目；都不知道：null（樞理要選）
export function guessSize(lampName, amount, catalog, prices = DEFAULT_PRICES) {
  if (amount === prices.big) return "big";
  if (amount === prices.small) return "small";
  if (amount == null && catalog?.big?.includes(lampName)) return "big";
  if (amount == null && catalog?.small?.includes(lampName)) return "small";
  return null;
}

// 一筆的燈的大小：每盞燈一個（一格寫好幾盞時，金額是加起來的，只好一盞一盞照名目猜）
export function guessSizes(record, catalog, prices = DEFAULT_PRICES) {
  const amount = record.lamps.length === 1 ? record.amount : null;
  return record.lamps.map((n) => guessSize(n, amount, catalog, prices));
}

// 照 breaks 分成一戶一戶。sizes[i][j]：第 i 筆第 j 盞燈的大小。
// 一戶 = { hid: 戶號, name: 第一個人的名字, address: 第一個有寫的地址, idx: [第幾筆…],
//         people: [{ name, birth, hour, zodiac, address, lamps: [{ name, size }], jigai: [名目] }] }
// 有戶號：同一個戶號就是同一戶（就算 Excel 裡沒排在一起）；沒有戶號：照 breaks
export function groupHouseholds(records, breaks, sizes) {
  const out = [];
  const byHid = hasHids(records);
  records.forEach((r, i) => {
    let home = byHid ? out.find((h) => h.hid === r.hid) : null;
    if (!home && (byHid || breaks[i] || !out.length)) {
      home = { hid: r.hid, name: r.name, address: "", idx: [], people: [] };
      out.push(home);
    }
    home ??= out[out.length - 1];
    home.idx.push(i);
    // 戶名 = 第一位「人」（第一列常常是公司：LINE 訊息不要寫「○○公司 您好」）
    if (isCompany(home.name) && !isCompany(r.name)) home.name = r.name;
    if (!home.address && r.address) home.address = r.address;
    let person = home.people.find((p) => (r.uid ? p.uid === r.uid : p.name === r.name));
    if (!person) {
      person = { uid: r.uid ?? "", name: r.name, birth: r.birth, hour: r.hour, zodiac: r.zodiac, address: r.address, lamps: [], jigai: [] };
      home.people.push(person);
    }
    r.lamps.forEach((n, j) => person.lamps.push({ name: n, size: sizes?.[i]?.[j] ?? null }));
    for (const j of r.jigai) if (!person.jigai.includes(j)) person.jigai.push(j);
  });
  return out;
}

// 匯入前檢查：還有不知道大小的燈 → { error: "size", at: 第幾戶 }；太多戶、一戶太多列也不行
export function checkImport(households) {
  if (!households.length) return { error: "empty" };
  if (households.length > MAX_HOUSEHOLDS) return { error: "many" };
  // 有用戶號的話，每一戶都要有、而且是 H001 這種格式
  if (households.some((h) => h.hid)) {
    const bad = households.findIndex((h) => !HID_RE.test(h.hid ?? ""));
    if (bad >= 0) return { error: "hid", at: bad };
  }
  for (let h = 0; h < households.length; h++) {
    const lines = households[h].people.reduce((n, p) => n + p.lamps.length + p.jigai.length, 0);
    if (lines > MAX_LINES) return { error: "lines", at: h };
    if (households[h].people.some((p) => p.lamps.some((l) => !SIZE_NAMES[l.size]))) return { error: "size", at: h };
  }
  return { error: null };
}

const priceOf = (prices, key) => {
  const n = Number(prices?.[key]);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

// 一戶要付多少：光明燈照大小算；祭改有設價錢才算（沒設：另計，不算進來）
export function householdTotal(household, prices = DEFAULT_PRICES) {
  let lamps = 0;
  let jigai = 0;
  for (const p of household?.people ?? []) {
    for (const l of p.lamps) lamps += priceOf(prices, l.size);
    jigai += p.jigai.length * priceOf(prices, "jigai");
  }
  return { lamps, jigai, total: lamps + jigai };
}

// 一個人在 Excel 的金額跟系統算的不一樣（例如名目、大小選錯）：給樞理看的提醒
export function amountMismatch(record, sizes, prices = DEFAULT_PRICES) {
  if (record.amount == null) return null;
  const counted = sizes.reduce((n, s) => n + priceOf(prices, s), 0) + record.jigai.length * priceOf(prices, "jigai");
  return counted === record.amount ? null : { excel: record.amount, counted };
}

// 樞理從管理頁按「看」來的：回管理頁的網址（test/source-sheet.test.mjs 11k），練習模式也帶著
// 回答可能亂序回來：只收最後一次問的，舊的晚到回 null（test/source-sheet.test.mjs 12e、docs/tla/AdminList.tla）
export function latestOnly(ask) {
  let last = 0;
  return async (...args) => {
    const mine = ++last;
    try {
      const out = await ask(...args);
      return mine === last ? out : null;
    } catch (err) {
      if (mine === last) throw err;
      return null; // 舊的出錯也不要：新的那個會說結果
    }
  };
}

export function adminBackLink(href) {
  const here = new URL(href);
  const demo = here.searchParams.get("demo") === "1" ? "?demo=1" : "";
  return new URL(`lamp-admin.html${demo}#list`, here).href;
}

// 信用卡：金流頁面上加 2.8%（四捨五入到元）
export const cardAmount = (total, rate = CARD_FEE_RATE) => Math.round(total * (1 + rate));

export const money = (n) => `NT$ ${Math.round(Number(n) || 0).toLocaleString("en-US")}`;

// 轉帳回報：帳號末五碼，一定是 5 個數字（全形也認得）
export function cleanLast5(v) {
  const digits = text(v).replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  return /^\d{5}$/.test(digits) ? digits : null;
}

// 一戶的連結：短連結 h/#短編號，h/ 那頁轉到 household.html#h=編號（test/source-sheet.test.mjs 13d）。
// 編號在 # 後面：不會送到網站伺服器、不會進網站紀錄
const B62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const SHEET_ID = /^[0-9a-f]{20}$/;
const SHORT_ID = /^[0-9A-Za-z]{14}$/;
function shortId(id) {
  if (!SHEET_ID.test(id)) return id;
  let n = BigInt(`0x${id}`);
  let out = "";
  for (let i = 0; i < 14; i++) {
    out = B62[Number(n % 62n)] + out;
    n /= 62n;
  }
  return out;
}
function longId(s) {
  if (!SHORT_ID.test(s)) return s;
  let n = 0n;
  for (const c of s) n = n * 62n + BigInt(B62.indexOf(c));
  return n.toString(16).padStart(20, "0");
}
// LINE 照網址記住預覽（不看 # 後面）：改了預覽（household.html、h/ 的 og）就把這個數字加一，LINE 才會重抓（13d）
const PREVIEW_VERSION = 2;
export const householdLink = (base, id, demo = false) =>
  `${new URL("h/", base).href}?v=${PREVIEW_VERSION}${demo ? "&demo=1" : ""}#${encodeURIComponent(shortId(id))}`;
export function shortLinkTarget(href) {
  const url = new URL(href);
  const id = longId(decodeURIComponent(url.hash.slice(1)));
  const demo = url.searchParams.get("demo") === "1" ? "?demo=1" : "";
  return `${new URL("../household.html", url).href.split("?")[0]}${demo}#h=${encodeURIComponent(id)}`;
}
export function readHouseholdHash(hash) {
  const m = /^#?h=([A-Za-z0-9_-]{8,64})$/.exec(String(hash ?? ""));
  return m ? m[1] : null;
}

// 使用者 2026-12-05 指定的文字。LINE 的分享頁把 url 接在文字後面（line.me/R/msg/text/ 在電腦上會拿來源網址當 url，
// 所以直接連分享頁、url 放短網址；test/source-sheet.test.mjs 13f）
export function lineShare(url) {
  const text = "新年度光明燈將以續點方式延續道場對慈惠家人的祈福護佑。\n母娘依您家因緣所需，指示點燈項目。若無問題，我們將照此辦理囉～";
  return `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
}

// 信眾看到的每一行：「大燈・生意興隆　NT$ 3,600」
export function personLines(person, prices = DEFAULT_PRICES) {
  const lines = person.lamps.map((l) => ({ label: `${SIZE_NAMES[l.size] ?? "燈"}・${l.name}`, amount: priceOf(prices, l.size) }));
  const jp = priceOf(prices, "jigai");
  for (const j of person.jigai) lines.push({ label: `祭改・${j}`, amount: jp, separate: !jp });
  return lines;
}

// 第二次匯入：每一戶是新的、要更新、還是付過款不能改（規格第 9 點）。existing：管理頁讀到的各戶
// prices：試算表「設定」裡的價錢（預覽跟試算表算的才會一樣）
export function planImport(households, existing = [], prices = DEFAULT_PRICES) {
  const byHid = new Map(existing.filter((h) => h.hid).map((h) => [h.hid, h]));
  const items = households.map((home) => {
    const old = home.hid ? byHid.get(home.hid) : null;
    const after = householdTotal(home, prices).total;
    if (!old) return { home, kind: "new", after };
    if (!canUpdate(old)) return { home, kind: "locked", old, before: old.total, after };
    const next = afterUpdate({ paid: 0, lastReceived: 0, voided: false, version: 1, ...old }, after);
    return { home, kind: "update", old, next, before: old.total, after, reconfirm: old.status === STATUS.confirmed };
  });
  const count = (kind) => items.filter((x) => x.kind === kind).length;
  return { items, made: count("new"), updated: count("update"), locked: count("locked"), send: items.filter((x) => x.kind !== "locked").map((x) => x.home) };
}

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
export { STATUS, settle, amountDue, refundDue, canUpdate, canVoidInBatch, afterUpdate, afterVoid, afterUnvoid, afterReceive, afterUnreceive, afterRefund, afterConfirm, afterReport };
