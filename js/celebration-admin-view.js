// 樞理的堂慶管理（celebration-admin.html）：建場次、替所有戶做邀請、傳連結、看回覆、對隨喜的帳。規格 docs/spec-tangqing.md T9–T14。
import { createCelebrationStore } from "./celebration-store.js";
import { sessionStore, rememberPassword, recallPassword, forgetPassword } from "./admin-session.js";
import { CEL_REPLY, celInTransit, celGiftStatus, celTotals, inviteLink, inviteLineShare, mapChoice, mapUrlFor } from "./celebration.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};
const say = (id, text) => {
  $(id).textContent = text;
};
const store = createCelebrationStore();
const demo = location.search.includes("demo=1");
let password = "";
let events = [];
let invites = [];
let busy = false;

const ERRORS = {
  password: "密碼不對。",
  locked: "密碼錯太多次，10 分鐘後再試。",
  invalid: "場次資料不對：名稱、時間、地點一定要填，也不能用 = + - @ 開頭；自己貼的地圖連結要是 Google 地圖的網址。",
  "not found": "找不到（可能剛被別人改了），請按重新整理。",
  state: "狀態剛剛變了（可能信眾剛改過），已經重新整理，請再看一次。",
  storage: "這台裝置存不了（可能是私密瀏覽），請換一般視窗再試。",
  network: "連不上，請檢查網路再試一次。"
};
const failText = (code) => ERRORS[code] ?? `出錯了（${code}）`;

// 送出、等回答；失敗就在 msgId 說原因，回傳 null
async function call(work, msgId, busyText = "送出中…") {
  say(msgId, busyText);
  try {
    const out = await work();
    if (out?.ok) return out;
    say(msgId, failText(out?.error));
  } catch {
    say(msgId, failText("network"));
  }
  return null;
}

const currentEvent = () => events.find((e) => e.id === $("eventSelect").value) ?? null;

function fillForm(e) {
  $("eventName").value = e?.name ?? "";
  $("eventWhen").value = e?.when ?? "";
  $("eventPlace").value = e?.place ?? "";
  $("eventDeadline").value = e?.deadline ?? "";
  $("eventMessage").value = e?.message ?? "";
  const choice = e ? mapChoice(e.map) : "taichung";
  $("eventMap").value = choice;
  $("eventMapUrl").value = choice === "custom" ? (e?.map ?? "") : "";
  showMapBox();
  $("inviteAll").disabled = !e;
}

function showMapBox() {
  $("eventMapCustom").hidden = $("eventMap").value !== "custom";
}

function renderEventOptions(selectId) {
  const select = $("eventSelect");
  select.replaceChildren(el("option", { value: "" }, "＋ 新的一場"), ...events.map((e) => el("option", { value: e.id }, e.name)));
  select.value = selectId ?? "";
  fillForm(currentEvent());
}

async function loadEvents(selectId) {
  const out = await call(() => store.listEvents(password), "eventMsg", "讀場次中…");
  if (!out) return;
  say("eventMsg", "");
  events = out.events;
  renderEventOptions(selectId ?? events.at(-1)?.id);
  await loadList();
}

async function saveEvent() {
  const id = $("eventSelect").value;
  const event = { name: $("eventName").value, when: $("eventWhen").value, place: $("eventPlace").value, deadline: $("eventDeadline").value, message: $("eventMessage").value, map: mapUrlFor($("eventMap").value, $("eventMapUrl").value) };
  const out = await call(() => store.saveEvent(password, id ? { ...event, id } : event), "eventMsg");
  if (!out) return;
  await loadEvents(out.event.id);
  say("eventMsg", id ? "改好了。已經傳出去的連結會看到新的內容。" : "建好了。下一步：按「替所有戶做邀請」。");
}

async function inviteAll() {
  const e = currentEvent();
  if (!e) return;
  const out = await call(() => store.inviteAll(password, e.id), "eventMsg", "做邀請中…");
  if (!out) return;
  say("eventMsg", out.made ? `做好了 ${out.made} 戶的邀請。下面每一戶都有連結，可以複製或用 LINE 傳。` : "每一戶都已經有邀請了，沒有新的。");
  await loadList();
}

function replyText(inv) {
  if (inv.voided) return "已作廢";
  if (inv.reply === CEL_REPLY.come) return `出席 ${inv.count} 位`;
  return inv.reply;
}

function giftText(inv) {
  const status = celGiftStatus(inv);
  return status ? `${inv.gift} 元（${status}）` : "";
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    say("listMsg", "連結已複製。");
  } catch {
    prompt("請複製：", text);
  }
}

function actionButton(text, quiet, ask, work) {
  const b = el("button", { className: `lamp-btn hh-small-btn${quiet ? " lamp-btn-quiet" : ""}`, type: "button" }, text);
  b.addEventListener("click", async () => {
    if (busy || (ask && !confirm(ask))) return;
    busy = true;
    b.disabled = true;
    const out = await call(work, "listMsg");
    busy = false;
    b.disabled = false;
    if (out) say("listMsg", "好了。");
    await loadList(true);
  });
  return b;
}

function rowButtons(inv) {
  const who = `${inv.hid ? `${inv.hid} ` : ""}${inv.name}`;
  if (inv.voided) return [actionButton("取消作廢", true, "", () => store.voidInvite(password, inv.id, false))];
  const out = [];
  if (celInTransit(inv)) out.push(actionButton(`收到 ${inv.gift} 元`, false, `${who}：確定在帳戶看到 ${inv.gift} 元（末五碼 ${inv.last5}）？`, () => store.markReceived(password, inv.id, true, inv.gift)));
  if (inv.received > 0) out.push(actionButton("改回未收", true, `${who}：改回「還沒收到」？`, () => store.markReceived(password, inv.id, false)));
  if (!celInTransit(inv)) out.push(actionButton("作廢", true, `${who}：作廢這份邀請？信眾的連結會停用。`, () => store.voidInvite(password, inv.id, true)));
  return out;
}

const FILTERS = {
  "": () => true,
  gift: (inv) => inv.gift > 0,
  voided: (inv) => inv.voided
};
const shown = (inv) => {
  const f = $("replyFilter").value;
  return f in FILTERS ? FILTERS[f](inv) : !inv.voided && inv.reply === f;
};

function renderTotals() {
  const t = celTotals(invites);
  const lines = [`共 ${t.homes} 戶：出席 ${t.come} 戶（${t.people} 位）、不克前來 ${t.away} 戶、未回覆 ${t.none} 戶。`, `隨喜：回報 ${t.giftReported} 元，已收 ${t.giftReceived} 元。`];
  if (t.voided) lines.push(`另有作廢 ${t.voided} 戶。`);
  say("totals", lines.join(" "));
}

function renderList() {
  renderTotals();
  const e = currentEvent();
  const body = $("inviteTable").querySelector("tbody");
  body.replaceChildren();
  for (const inv of invites.filter(shown)) {
    const url = inviteLink(location.href, inv.id, demo);
    const copy = el("button", { className: "lamp-btn lamp-btn-quiet hh-small-btn", type: "button" }, "複製");
    copy.addEventListener("click", () => copyText(url));
    const line = el("a", { className: "lamp-btn lamp-btn-quiet hh-small-btn", href: inviteLineShare(url, e?.name ?? "堂慶"), target: "_blank", rel: "noopener" }, "LINE");
    const open = el("a", { className: "lamp-btn lamp-btn-quiet hh-small-btn", href: url, target: "_blank", rel: "noopener" }, "看");
    body.append(
      el(
        "tr",
        {},
        el("td", {}, inv.hid || ""),
        el("td", {}, inv.name),
        el("td", {}, replyText(inv)),
        el("td", {}, giftText(inv)),
        el("td", {}, inv.last5 || ""),
        el("td", { className: "hh-actions" }, copy, line, open),
        el("td", { className: "hh-actions" }, ...rowButtons(inv))
      )
    );
  }
  if (!body.children.length) body.append(el("tr", {}, el("td", { colSpan: 7 }, e ? (invites.length ? "這個篩選沒有符合的戶。" : "還沒有邀請：按上面的「替所有戶做邀請」。") : "先選一場，或建一場新的。")));
}

async function loadList(keepMessage = false) {
  const e = currentEvent();
  if (!e) {
    invites = [];
    return renderList();
  }
  const out = await call(() => store.listInvites(password, e.id), "listMsg", keepMessage ? $("listMsg").textContent : "讀名單中…");
  if (!out) return;
  if (!keepMessage) say("listMsg", "");
  invites = out.invites;
  renderList();
}

async function login(pw) {
  say("loginMsg", "確認中…");
  let out;
  try {
    out = await store.checkPassword(pw);
  } catch {
    out = { ok: false, error: "network" };
  }
  if (!out?.ok) return say("loginMsg", failText(out?.error));
  password = pw;
  rememberPassword(sessionStore(), pw);
  say("loginMsg", "已登入。");
  $("adminLogout").hidden = false;
  $("adminTools").hidden = false;
  await loadEvents();
}

function start() {
  $("lampDemo").hidden = !store.demo;
  $("adminLogin").addEventListener("click", () => login($("adminPassword").value));
  $("adminPassword").addEventListener("keydown", (e) => e.key === "Enter" && login($("adminPassword").value));
  $("adminLogout").addEventListener("click", () => {
    forgetPassword(sessionStore());
    location.reload();
  });
  $("eventSelect").addEventListener("change", () => {
    fillForm(currentEvent());
    say("eventMsg", "");
    loadList();
  });
  $("eventMap").addEventListener("change", () => {
    showMapBox();
    if ($("eventMap").value === "custom") $("eventMapUrl").focus();
  });
  $("saveEvent").addEventListener("click", saveEvent);
  $("inviteAll").addEventListener("click", inviteAll);
  $("replyFilter").addEventListener("change", renderList);
  $("refreshBtn").addEventListener("click", () => loadList());
  const saved = recallPassword(sessionStore());
  if (saved) login(saved);
}

start();
