// 樞理的「光明燈各戶管理」（lamp-admin.html）：登入 → 匯入 Excel、檢查分戶 → 建立 → 每戶的連結、對帳。
// 計算在 js/household.js，讀寫試算表在 js/lamp-store.js（tools/lamp-sheet.gs）。
import { createStore } from "./lamp-store.js";
import { sessionStore, rememberPassword, recallPassword, forgetPassword } from "./admin-session.js";
import {
  readRows,
  guessBreaks,
  guessSizes,
  hasHids,
  HID_RE,
  groupHouseholds,
  checkImport,
  householdTotal,
  amountMismatch,
  money,
  householdLink,
  planImport,
  amountDue,
  refundDue,
  canVoidInBatch,
  DEFAULT_PRICES,
  lineShare,
  SIZE_NAMES,
  STATUS,
  MAX_HOUSEHOLDS,
  MAX_LINES
} from "./household.js";

const $ = (id) => document.getElementById(id);
const store = createStore();
const session = sessionStore();
const SHEETJS = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
const ERRORS = {
  password: "密碼不對。",
  "no password": "請先在試算表的「設定」分頁設定密碼（B1 那一格）。",
  locked: "密碼錯太多次，請 10 分鐘後再試。",
  storage: "這台裝置不能存（可能是私密瀏覽）。",
  size: "有燈還沒選大燈或小燈。",
  invalid: "資料有不對的地方，請重新選檔案再試。",
  unknown: "試算表的程式還是舊的：請照 tools/lamp-sheet.gs 最上面的說明，貼上新版、部署「新版本」。"
};
let password = "";
let catalog = { big: [], small: [] };
let records = [];
let breaks = [];
let sizes = [];
let homes = [];
let busy = false;

const say = (id, text) => {
  $(id).textContent = text;
};
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

// ── 登入 ──
// remembered：這個分頁之前登入過、記住的密碼（重新整理、按「看」回來不用再打）
async function login(typed = $("adminPassword").value, remembered = false) {
  if (busy) return;
  busy = true;
  $("adminLogin").disabled = true;
  say("loginMsg", "確認密碼中…");
  try {
    const out = await store.checkPassword(typed);
    if (!out?.ok) {
      if (remembered) forgetPassword(session);
      return say("loginMsg", remembered ? "請重新輸入密碼。" : ERRORS[out?.error] ?? "密碼不對。");
    }
    password = typed;
    rememberPassword(session, typed);
    $("adminLogout").hidden = false;
    catalog = await store.loadCatalog().catch(() => catalog);
    $("adminTools").hidden = false;
    say("loginMsg", "已登入。");
    loadList();
  } catch {
    say("loginMsg", "連不上試算表，請稍後再試。");
  } finally {
    busy = false;
    $("adminLogin").disabled = false;
  }
}

function logout() {
  forgetPassword(session);
  password = "";
  $("adminPassword").value = "";
  $("adminTools").hidden = true;
  $("adminLogout").hidden = true;
  say("loginMsg", "已登出。");
}

// ── 匯入 Excel ──
function loadSheetJs() {
  if (globalThis.XLSX) return Promise.resolve(globalThis.XLSX);
  return new Promise((resolve, reject) => {
    const s = el("script", { src: SHEETJS, onload: () => resolve(globalThis.XLSX), onerror: reject });
    document.head.append(s);
  });
}

async function readFile(file) {
  const XLSX = await loadSheetJs();
  const book = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
  // 第一個有「地址」或「光明燈」標題的工作表
  for (const name of book.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, raw: false, defval: "" });
    const out = readRows(rows);
    if (!out.error) return out;
  }
  return { records: [], error: "header" };
}

async function pickFile() {
  const file = $("excelFile").files?.[0];
  $("preview").hidden = true;
  if (!file) return;
  say("importMsg", "讀檔中…");
  try {
    const out = await readFile(file);
    if (out.error) return say("importMsg", "這個檔案找不到「光明燈項目」或「地址」的標題列，或是沒有任何一盞燈。");
    records = out.records;
    breaks = guessBreaks(records);
    sizes = records.map((r) => guessSizes(r, catalog));
    say("importMsg", hasHids(records) ? `讀到 ${records.length} 列，照 Excel 的「戶號」分戶。請檢查燈的大小。` : `讀到 ${records.length} 列。這個檔案沒有「戶號」欄，系統先照地址猜分戶，請檢查。`);
    say("createMsg", "");
    await loadList(); // 對照最新的各戶：哪些是新的、哪些要更新、哪些付過款不能改
    renderPreview();
    $("preview").hidden = false;
  } catch {
    say("importMsg", "讀不了這個檔案（Excel 檔壞掉、或網路連不到 Excel 讀取工具）。");
  }
}

function sizeSelect(i, j) {
  const select = el("select", { className: "lamp-input hh-size" });
  select.setAttribute("aria-label", `第 ${records[i].row} 列「${records[i].lamps[j]}」是大燈還是小燈`);
  select.append(new Option("選大小", ""), new Option(SIZE_NAMES.big, "big"), new Option(SIZE_NAMES.small, "small"));
  select.value = sizes[i][j] ?? "";
  if (!sizes[i][j]) select.classList.add("hh-missing");
  select.addEventListener("change", () => {
    sizes[i][j] = select.value || null;
    renderPreview();
  });
  return select;
}

function renderPreview() {
  homes = groupHouseholds(records, breaks, sizes);
  const byHid = hasHids(records);
  const unknown = sizes.flat().filter((s) => !s).length;
  const noHid = byHid ? homes.filter((h) => !HID_RE.test(h.hid)).length : 0;
  const plan = planImport(homes, listed, sheetPrices);
  const planText = plan.updated || plan.locked ? `。新的 ${plan.made} 戶、更新 ${plan.updated} 戶` + (plan.locked ? `、${plan.locked} 戶付過款不能改` : "") : "";
  say(
    "previewSummary",
    `共 ${homes.length} 戶、${records.length} 列，合計 ${money(homes.reduce((n, h) => n + householdTotal(h, sheetPrices).total, 0))}` +
      (unknown ? `；還有 ${unknown} 盞燈沒選大小` : "") +
      (noHid ? `；${noHid} 戶的戶號沒填或格式不對（要像 H001）` : "") +
      planText
  );
  const list = $("previewList");
  list.replaceChildren();
  homes.forEach((home, h) => {
    const card = el("div", { className: "hh-card" });
    const label = byHid ? home.hid || "（沒有戶號）" : `第 ${h + 1} 戶`;
    card.append(el("p", { className: "hh-card-title" }, `${label}：${home.name}（${home.people.length} 人）· ${money(householdTotal(home, sheetPrices).total)}`));
    if (home.address) card.append(el("p", { className: "small hh-addr" }, home.address));
    card.append(el("p", { className: "small hh-plan" }, planLabel(plan.items[h])));
    for (const i of home.idx) {
      const r = records[i];
      const row = el("div", { className: "hh-row" });
      const who = el("span", { className: "hh-who" }, el("span", { className: "hh-rownum" }, `第 ${r.row} 列`), r.continued ? `（${r.name}）` : r.name);
      const lamps = el("span", { className: "hh-lamps" });
      r.lamps.forEach((n, j) => lamps.append(el("span", { className: "hh-lamp" }, n, sizeSelect(i, j))));
      for (const j of r.jigai) lamps.append(el("span", { className: "hh-lamp" }, `祭改・${j}`));
      row.append(who, lamps);
      if (r.address && r.address !== home.address) row.append(el("span", { className: "small hh-other-addr" }, r.address));
      const off = amountMismatch(r, sizes[i]);
      if (off) row.append(el("span", { className: "hh-warn" }, `Excel 金額 ${money(off.excel)}，系統算 ${money(off.counted)}`));
      // 分戶（沒有戶號的檔案才有）：每戶第一列可以併到上一戶；其他列可以從這裡分開（同一個人的第二盞燈不能跟他自己分開）
      const samePerson = i > 0 && (r.continued || r.name === records[i - 1].name);
      if (!byHid && i > 0 && !samePerson) {
        const merge = breaks[i];
        const btn = el("button", { className: "lamp-btn lamp-btn-quiet hh-split", type: "button" }, merge ? "併到上一戶" : "從這裡分開");
        btn.addEventListener("click", () => {
          breaks[i] = !merge;
          renderPreview();
        });
        row.append(btn);
      }
      card.append(row);
    }
    list.append(card);
  });
}

// 這一戶匯入以後會怎樣（規格第 9、10 點）
function planLabel(item) {
  if (item.kind === "new") return "新的一戶";
  if (item.kind === "locked") return `${item.old.status}：信眾回報轉帳了，還沒對帳，不能改，這次跳過（請先對帳）`;
  const { old, next } = item;
  const head = `${old.voided ? "恢復（作廢過）" : "更新"}：原本 ${money(item.before)} → ${money(item.after)}`;
  if (next.status === STATUS.refund) return `${head}；已付 ${money(old.paid)}，多收了 ${money(refundDue(next))}，會變待退款`;
  if (old.paid > 0 && amountDue(next) > 0) return `${head}；已付 ${money(old.paid)}，信眾要再按一次同意、補 ${money(amountDue(next))}`;
  if (next.status === STATUS.paid) return `${head}；錢一樣，還是已付款`;
  return head + (item.reconfirm ? "（信眾已經同意過，要再按一次同意）" : "");
}

// 還沒對帳的戶：網頁先拿掉的、和試算表那邊擋下來的（剛好有人在這之間回報轉帳）合在一起說
function importResult(out, plan) {
  const skipped = [...new Set([...plan.items.filter((x) => x.kind === "locked").map((x) => x.home.hid), ...(out.skipped ?? [])])];
  const updated = out.updated?.length ?? 0;
  return (
    `建好了 ${out.made.length} 戶` +
    (updated ? `、更新了 ${updated} 戶（連結不變）` : "") +
    (skipped.length ? `；跳過 ${skipped.length} 戶還沒對帳的：${skipped.slice(0, 10).join("、")}${skipped.length > 10 ? "…" : ""}` : "") +
    (out.made.length ? "。新的戶可以在下面複製連結，用 LINE 傳給那戶的負責人。" : "。")
  );
}

async function createHomes() {
  if (busy) return;
  const check = checkImport(homes);
  if (check.error) {
    const msg = {
      empty: "沒有資料。",
      many: `一次最多 ${MAX_HOUSEHOLDS} 戶，請把 Excel 分成幾個檔案。`,
      lines: `第 ${check.at + 1} 戶超過 ${MAX_LINES} 列，可能分戶分錯了。`,
      size: `${homes[check.at]?.hid || `第 ${check.at + 1} 戶`} 還有燈沒選大燈或小燈。`,
      hid: `${homes[check.at]?.name ?? ""} 那一戶的戶號沒填或格式不對（要像 H001）。`
    }[check.error];
    return say("createMsg", msg);
  }
  const plan = planImport(homes, listed, sheetPrices);
  if (!plan.send.length) return say("createMsg", "沒有要建立或更新的戶（信眾回報轉帳、還沒對帳的戶要先對帳）。");
  const note = homes.some((h) => h.hid) ? (plan.locked ? `（${plan.locked} 戶還沒對帳，跳過）` : "") : "（同一份 Excel 不要建兩次，會變成兩筆）";
  if (!confirm(`要建立 ${plan.made} 戶、更新 ${plan.updated} 戶嗎？${note}`)) return;
  busy = true;
  $("createBtn").disabled = true;
  say("createMsg", "建立中…");
  try {
    const out = await store.importHouseholds(password, plan.send.map(({ idx, ...h }) => h));
    if (out?.error === "exists") {
      const more = out.hids.length > 10 ? ` 等 ${out.hids.length} 戶` : "";
      return say("createMsg", `這些戶號已經建過了，請從 Excel 拿掉再匯入：${out.hids.slice(0, 10).join("、")}${more}`);
    }
    if (!out?.ok) return say("createMsg", ERRORS[out?.error] ?? "沒有建好，請再試一次。");
    say("createMsg", "");
    say("importMsg", importResult(out, plan));
    $("preview").hidden = true;
    $("excelFile").value = "";
    await loadList();
  } catch {
    say("createMsg", "沒有建好（可能是網路不穩）。請先按下面的「重新整理」看看有沒有建好，沒有再按一次。");
  } finally {
    busy = false;
    $("createBtn").disabled = false;
  }
}

// ── 各戶連結和付款 ──
let listed = [];
let sheetPrices = DEFAULT_PRICES; // 試算表「設定」裡的價錢（預覽用一樣的算）

async function loadList() {
  say("listMsg", "讀取中…");
  try {
    const out = await store.listHouseholds(password);
    if (!out?.ok) return say("listMsg", ERRORS[out?.error] ?? "讀不到。");
    listed = out.households;
    sheetPrices = out.prices ?? DEFAULT_PRICES;
    say("listMsg", "");
    renderList();
  } catch {
    say("listMsg", "讀不到，請稍後再按「重新整理」。");
  }
}

async function copyText(text, msgId) {
  try {
    await navigator.clipboard.writeText(text);
    say(msgId, "已複製連結。");
  } catch {
    prompt("請複製這個連結：", text);
  }
}

// 對帳、作廢、退款：ask 是要先問的話（null：不用問）
async function act(button, ask, work) {
  if (ask && !confirm(ask)) return;
  button.disabled = true;
  try {
    const out = await work();
    if (!out?.ok) return say("listMsg", out?.error === "state" ? "這一戶現在不能這樣改，請按「重新整理」看最新的狀態。" : ERRORS[out?.error] ?? "沒有改好，請再按一次。");
    const at = listed.findIndex((h) => h.id === out.household.id);
    if (at >= 0) listed[at] = { ...listed[at], ...out.household };
    renderList();
  } catch {
    say("listMsg", "沒有改好（可能是網路不穩），請再按一次。");
  } finally {
    button.disabled = false;
  }
}

function button(text, quiet, ask, work) {
  const b = el("button", { className: `lamp-btn hh-small-btn${quiet ? " lamp-btn-quiet" : ""}`, type: "button" }, text);
  b.addEventListener("click", () => act(b, ask, work));
  return b;
}

// 這一戶現在能按的：收款／退款／改回未收／作廢／取消作廢
function rowButtons(h) {
  const who = `${h.hid || ""} ${h.name}`.trim();
  const out = [];
  if (h.status === STATUS.refund) out.push(button(`已退款 ${money(refundDue(h))}`, false, `已經退給 ${who} ${money(refundDue(h))} 了嗎？`, () => store.refundHousehold(password, h.id, refundDue(h))));
  else if (amountDue(h) > 0) out.push(button(`已收到 ${money(amountDue(h))}`, false, null, () => store.markPaid(password, h.id, true, amountDue(h))));
  if (h.status === STATUS.paid) out.push(button("改回未收", true, "要改回「未收款」嗎？", () => store.markPaid(password, h.id, false)));
  if (h.voided) out.push(button("取消作廢", true, `要恢復 ${who} 嗎？連結會重新可以用。`, () => store.unvoidHousehold(password, h.id)));
  else if (h.status !== STATUS.reported) {
    const money_ = h.paid > 0 ? `已收的 ${money(h.paid)} 會變成待退款。` : "";
    out.push(button("作廢", true, `要作廢 ${who} 嗎？連結會停用，資料留在試算表。${money_}`, () => store.voidHousehold(password, h.id)));
  }
  return out;
}

async function voidAll() {
  const can = listed.filter(canVoidInBatch).length;
  const kept = listed.filter((h) => !h.voided && !canVoidInBatch(h)).length;
  if (!can) return say("listMsg", kept ? `沒有可以一次作廢的戶：剩下的 ${kept} 戶收過錢或還沒對帳，要一戶一戶處理。` : "沒有可以作廢的戶。");
  const keptText = kept ? `收過錢、還沒對帳的 ${kept} 戶不會動，要一戶一戶處理。` : "";
  if (!confirm(`全部作廢：要作廢 ${can} 戶嗎？連結會停用，資料留在試算表；之後同一個戶號再匯入就會恢復。${keptText}`)) return;
  $("voidAllBtn").disabled = true;
  try {
    const out = await store.voidAll(password);
    if (!out?.ok) return say("listMsg", ERRORS[out?.error] ?? "沒有改好，請再按一次。");
    await loadList(); // 先重讀再說結果（重讀會清掉訊息）
    say("listMsg", `作廢了 ${out.voided.length} 戶` + (out.kept.length ? `；沒動的 ${out.kept.length} 戶（收過錢或還沒對帳）：${out.kept.slice(0, 10).join("、")}` : "") + "。");
  } catch {
    say("listMsg", "沒有改好（可能是網路不穩），請先按「重新整理」看看。");
  } finally {
    $("voidAllBtn").disabled = false;
  }
}

function renderList() {
  const filter = $("statusFilter").value;
  const count = (s) => listed.filter((h) => h.status === s).length;
  say("listCounts", listed.length ? `共 ${listed.length} 戶：` + Object.values(STATUS).map((s) => `${s} ${count(s)}`).join("、") : "還沒有任何一戶。");
  const body = $("homeTable").tBodies[0];
  body.replaceChildren();
  const byHid = (a, b) => String(a.hid ?? "").localeCompare(String(b.hid ?? ""), "en", { numeric: true });
  for (const h of listed.filter((x) => !filter || x.status === filter).sort(byHid)) {
    // ?demo=1 練習的時候，做出來的連結也要是練習的（不然信眾頁會去讀真的試算表）
    const url = householdLink(location.href, h.id).replace("#", location.search.includes("demo=1") ? "?demo=1#" : "#");
    const copy = el("button", { className: "lamp-btn lamp-btn-quiet hh-small-btn", type: "button" }, "複製");
    copy.addEventListener("click", () => copyText(url, "listMsg"));
    const line = el("a", { className: "lamp-btn lamp-btn-quiet hh-small-btn", href: lineShare(h.name, url), target: "_blank", rel: "noopener" }, "LINE");
    const open = el("a", { className: "lamp-btn lamp-btn-quiet hh-small-btn", href: url, target: "_blank", rel: "noopener" }, "看");
    const status = el("span", { className: `hh-status hh-status-${Object.keys(STATUS).find((k) => STATUS[k] === h.status) ?? "pending"}` }, h.status);
    body.append(
      el(
        "tr",
        {},
        el("td", {}, h.hid || ""),
        el("td", {}, h.name),
        el("td", {}, String(h.people)),
        el("td", {}, money(h.total)),
        el("td", {}, h.paid ? money(h.paid) : ""),
        el("td", {}, status),
        el("td", {}, h.last5 || ""),
        el("td", { className: "hh-actions" }, copy, line, open),
        el("td", { className: "hh-actions" }, ...rowButtons(h))
      )
    );
  }
}

$("lampDemo").hidden = !store.demo;
$("adminLogin").addEventListener("click", () => login());
$("adminLogout").addEventListener("click", logout);
$("adminPassword").addEventListener("keydown", (e) => {
  if (e.key === "Enter") login();
});
$("excelFile").addEventListener("change", pickFile);
$("createBtn").addEventListener("click", createHomes);
$("refreshBtn").addEventListener("click", loadList);
$("voidAllBtn").addEventListener("click", voidAll);
$("statusFilter").addEventListener("change", renderList);
const saved = recallPassword(session);
if (saved) login(saved, true);
