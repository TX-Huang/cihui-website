// 樞理的祭改管理（jigai-admin.html）：開一期、替所有戶做祭改單、排項目、傳連結、對帳、下載名冊。規格 docs/spec-jigai.md J17–J23、J29。
import { createJigaiStore } from "./jigai-store.js";
import { sessionStore, rememberPassword, recallPassword, forgetPassword } from "./admin-session.js";
import { JG_ITEMS, JG_STATUS, jgPersonTotal, jgPlanTotal, jgTotals, jigaiLink, jigaiLineShare, slipState, rosterCsv, money } from "./jigai.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};
const say = (id, text) => {
  $(id).textContent = text;
};
const store = createJigaiStore();
const demo = location.search.includes("demo=1");
let password = "";
let rounds = [];
let slips = [];
let editing = null; // 正在排項目的那一張：{ id, hid, name, people: [{ uid, name, items }] }
let busy = false;

const ERRORS = {
  password: "密碼不對。",
  locked: "密碼錯太多次，10 分鐘後再試。",
  invalid: "資料不對：名稱、祭改日期一定要填，也不能用 = + - @ 開頭；有做的人一定要有基本祭改。",
  "not found": "找不到（可能剛被別人改了），請按重新整理。",
  state: "狀態剛剛變了（可能信眾剛確認或回報），已經重新整理，請再看一次。",
  voided: "這張已經作廢了。",
  storage: "這台裝置存不了（可能是私密瀏覽），請換一般視窗再試。",
  network: "連不上，請檢查網路再試一次。",
  unknown: "後台程式還沒更新：請到 Apps Script 加上 jigai-sheet 這個檔案，再重新部署（新版本）。"
};
const failText = (code) => ERRORS[code] ?? `出錯了（${code}）`;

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

const currentRound = () => rounds.find((r) => r.id === $("roundSelect").value) ?? null;

function fillForm(r) {
  $("roundName").value = r?.name ?? "";
  $("roundDate").value = r?.date ?? "";
  $("roundDeadline").value = r?.deadline ?? "";
  $("makeAll").disabled = !r;
}

function renderRoundOptions(selectId) {
  const select = $("roundSelect");
  select.replaceChildren(el("option", { value: "" }, "＋ 新的一期"), ...rounds.map((r) => el("option", { value: r.id }, r.name)));
  select.value = selectId ?? "";
  fillForm(currentRound());
}

async function loadRounds(selectId) {
  const out = await call(() => store.listRounds(password), "roundMsg", "讀資料中…");
  if (!out) return;
  say("roundMsg", "");
  rounds = out.rounds;
  renderRoundOptions(selectId ?? rounds.at(-1)?.id);
  await loadList();
}

async function saveRound() {
  const id = $("roundSelect").value;
  const round = { name: $("roundName").value, date: $("roundDate").value, deadline: $("roundDeadline").value };
  const out = await call(() => store.saveRound(password, id ? { ...round, id } : round), "roundMsg");
  if (!out) return;
  await loadRounds(out.round.id);
  say("roundMsg", id ? "改好了。已經傳出去的連結會看到新的內容。" : "建好了。下一步：按「替所有戶做祭改單」。");
}

async function makeAll() {
  const r = currentRound();
  if (!r) return;
  const out = await call(() => store.makeAll(password, r.id), "roundMsg", "做祭改單中…");
  if (!out) return;
  say("roundMsg", out.made ? `做好了 ${out.made} 戶。每個人先排了基本祭改；要加項目，在下面那一戶按「排項目」。` : "每一戶都已經有祭改單了，沒有新的。");
  await loadList();
}

// ── 排項目（J19） ──
function openPlan(s) {
  editing = { id: s.id, hid: s.hid, name: s.name, people: s.people.map((p) => ({ ...p, items: [...p.items] })) };
  $("planBox").hidden = false;
  say("planTitle", `排項目：${s.hid ? `${s.hid} ` : ""}${s.name}`);
  say("planMsg", "");
  renderPlan();
  $("planTitle").focus();
  $("planBox").scrollIntoView({ behavior: "smooth", block: "start" });
}

function closePlan() {
  editing = null;
  $("planBox").hidden = true;
}

function toggle(person, itemId, on) {
  if (itemId === "skip") person.items = on ? [] : ["base"];
  else {
    const set = new Set(person.items.length ? person.items : ["base"]);
    if (on) set.add(itemId);
    else set.delete(itemId);
    person.items = JG_ITEMS.map((i) => i.id).filter((x) => set.has(x));
  }
  renderPlan();
}

function checkbox(label, checked, disabled, onChange) {
  const box = el("input", { type: "checkbox", checked, disabled });
  box.addEventListener("change", () => onChange(box.checked));
  return el("label", { className: "jg-check" }, box, ` ${label}`);
}

function renderPlan() {
  const box = $("planPeople");
  box.replaceChildren();
  for (const p of editing.people) {
    const skip = p.items.length === 0;
    const card = el("fieldset", { className: "hh-person jg-plan-person" }, el("legend", { className: "hh-person-name" }, `${p.name}${p.birth ? `（${p.birth}${p.hour ? ` ${p.hour}` : ""}）` : ""}`));
    card.append(checkbox("這次不做", skip, false, (on) => toggle(p, "skip", on)));
    for (const item of JG_ITEMS) {
      const label = `${item.name} ${money(item.price)}`;
      card.append(checkbox(label, p.items.includes(item.id), skip || item.id === "base", (on) => toggle(p, item.id, on)));
    }
    card.append(el("p", { className: "small" }, `小計 ${money(jgPersonTotal(p.items))}`));
    box.append(card);
  }
  say("planTotal", money(jgPlanTotal(editing.people)));
}

async function savePlan() {
  if (!editing || busy) return;
  busy = true;
  const plan = editing.people.map((p) => ({ uid: p.uid, items: p.items }));
  const out = await call(() => store.plan(password, editing.id, plan), "planMsg", "存檔中…");
  busy = false;
  if (!out) return;
  say("listMsg", `${editing.name}：項目存好了，應付 ${money(out.slip.total)}。`);
  closePlan();
  await loadList(true);
}

// ── 名單（J20–J22） ──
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

function rowButtons(s) {
  const who = `${s.hid ? `${s.hid} ` : ""}${s.name}`;
  if (s.voided) return [actionButton("取消作廢", true, "", () => store.voidSlip(password, s.id, false))];
  const out = [];
  if (s.status === JG_STATUS.pending) {
    const plan = el("button", { className: "lamp-btn hh-small-btn", type: "button" }, "排項目");
    plan.addEventListener("click", () => openPlan(s));
    out.push(plan);
  }
  if (s.status === JG_STATUS.reported) out.push(actionButton(`收到 ${money(s.total)}`, false, `${who}：確定在帳戶看到 ${money(s.total)}（末五碼 ${s.last5}）？`, () => store.markReceived(password, s.id, true, s.total)));
  if (s.status === JG_STATUS.paid) out.push(actionButton("改回未收", true, `${who}：改回「還沒收到」？`, () => store.markReceived(password, s.id, false)));
  if (s.status === JG_STATUS.confirmed || s.status === JG_STATUS.reported) out.push(actionButton("退回重新確認", true, `${who}：退回讓您改項目？信眾要再按一次確認。`, () => store.returnSlip(password, s.id)));
  if (s.status === JG_STATUS.pending || s.status === JG_STATUS.confirmed) out.push(actionButton("作廢", true, `${who}：作廢這張祭改單？信眾的連結會停用。`, () => store.voidSlip(password, s.id, true)));
  return out;
}

function renderTotals() {
  const t = jgTotals(slips);
  const items = JG_ITEMS.filter((i) => t.items[i.id] > 0).map((i) => `${i.name} ${t.items[i.id]} 位`);
  const lines = [
    `共 ${t.homes} 戶：未回覆 ${t.pending}、已確認待付款 ${t.confirmed}、已回報 ${t.reported}、已收款 ${t.paid}、這次不做 ${t.nothing}。`,
    `應付 ${money(t.due)}，已回報 ${money(t.reportedSum)}，已收到 ${money(t.receivedSum)}。`
  ];
  if (items.length) lines.push(`已確認的項目：${items.join("、")}。`);
  if (t.voided) lines.push(`另有作廢 ${t.voided} 戶。`);
  say("totals", lines.join(" "));
}

function renderList() {
  renderTotals();
  const r = currentRound();
  const filter = $("statusFilter").value;
  const body = $("slipTable").querySelector("tbody");
  body.replaceChildren();
  for (const s of slips.filter((x) => !filter || slipState(x) === filter)) {
    const url = jigaiLink(location.href, s.id, demo);
    const copy = el("button", { className: "lamp-btn lamp-btn-quiet hh-small-btn", type: "button" }, "複製");
    copy.addEventListener("click", () => copyText(url));
    const line = el("a", { className: "lamp-btn lamp-btn-quiet hh-small-btn", href: jigaiLineShare(url, r?.name ?? "祭改"), target: "_blank", rel: "noopener" }, "LINE");
    const open = el("a", { className: "lamp-btn lamp-btn-quiet hh-small-btn", href: url, target: "_blank", rel: "noopener" }, "看");
    body.append(
      el(
        "tr",
        {},
        el("td", {}, s.hid || ""),
        el("td", {}, s.name),
        el("td", {}, slipState(s)),
        el("td", {}, money(s.total)),
        el("td", {}, s.last5 || ""),
        el("td", { className: "hh-actions" }, copy, line, open),
        el("td", { className: "hh-actions" }, ...rowButtons(s))
      )
    );
  }
  if (!body.children.length) body.append(el("tr", {}, el("td", { colSpan: 7 }, r ? (slips.length ? "這個篩選沒有符合的戶。" : "還沒有祭改單：按上面的「替所有戶做祭改單」。") : "先選一期，或建一期新的。")));
}

async function loadList(keepMessage = false) {
  const r = currentRound();
  if (!r) {
    slips = [];
    return renderList();
  }
  const out = await call(() => store.listSlips(password, r.id), "listMsg", keepMessage ? $("listMsg").textContent : "讀名單中…");
  if (!out) return;
  if (!keepMessage) say("listMsg", "");
  slips = out.slips;
  renderList();
}

function downloadRoster() {
  const r = currentRound();
  if (!r) return say("listMsg", "先選一期。");
  const blob = new Blob([rosterCsv(r, slips)], { type: "text/csv;charset=utf-8" });
  const a = el("a", { href: URL.createObjectURL(blob), download: `${r.name}名冊.csv` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  say("listMsg", "名冊下載好了（用 Excel 打開）。");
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
  await loadRounds();
}

function start() {
  $("lampDemo").hidden = !store.demo;
  $("adminLogin").addEventListener("click", () => login($("adminPassword").value));
  $("adminPassword").addEventListener("keydown", (e) => e.key === "Enter" && login($("adminPassword").value));
  $("adminLogout").addEventListener("click", () => {
    forgetPassword(sessionStore());
    location.reload();
  });
  $("roundSelect").addEventListener("change", () => {
    fillForm(currentRound());
    say("roundMsg", "");
    closePlan();
    loadList();
  });
  $("saveRound").addEventListener("click", saveRound);
  $("makeAll").addEventListener("click", makeAll);
  $("savePlan").addEventListener("click", savePlan);
  $("closePlan").addEventListener("click", closePlan);
  $("statusFilter").addEventListener("change", renderList);
  $("refreshBtn").addEventListener("click", () => loadList());
  $("downloadRoster").addEventListener("click", downloadRoster);
  const saved = recallPassword(sessionStore());
  if (saved) login(saved);
}

start();
