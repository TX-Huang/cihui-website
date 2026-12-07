// 信眾的「祭改核對與付款」（jigai.html#j=編號）：一戶一個連結。規格 docs/spec-jigai.md J7–J16b。
// 未確認：看樞理排好的項目和金額 →「確認」→ 已確認：轉帳、填末五碼 → 已回報：等樞理對帳 → 已收款。
import { createJigaiStore } from "./jigai-store.js";
import { sessionStore, recallPassword } from "./admin-session.js";
import { JG_STATUS, jgItem, jgPersonTotal, itemNote, readJigaiHash, cleanLast5, money } from "./jigai.js";

const $ = (id) => document.getElementById(id);
const store = createJigaiStore();
const id = readJigaiHash(location.hash);
// 這個分頁登入過管理頁：樞理在預覽，不替信眾按確認、回報（試用模式照常能按）
const fromAdmin = !!recallPassword(sessionStore());
const previewing = fromAdmin && !store.demo;
let slip = null;
let round = null;
let settings = null;
let busy = false;

const say = (target, text) => {
  $(target).textContent = text;
};
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

function renderPeople() {
  say("roundName", round.name);
  say("roundDate", round.date);
  say("roundDeadline", round.deadline);
  $("deadlineNote").hidden = !round.deadline;
  say("homeTitle", `${slip.name}`);
  const box = $("people");
  box.replaceChildren();
  for (const p of slip.people.filter((x) => x.items.length)) {
    const card = el("div", { className: "hh-person" });
    card.append(el("p", { className: "hh-person-name" }, p.name));
    const facts = [p.birth && `生日：${p.birth}`, p.hour && `時辰：${p.hour}`].filter(Boolean);
    if (facts.length) card.append(el("p", { className: "small hh-facts" }, ...facts.map((f) => el("span", { className: "hh-fact" }, f))));
    const list = el("ul", { className: "hh-lines" });
    for (const itemId of p.items) {
      const item = jgItem(itemId);
      const note = itemNote(itemId);
      const label = el("span", {}, item.name, ...(note ? [el("span", { className: "small jg-note" }, note)] : []));
      list.append(el("li", {}, label, el("span", { className: "hh-price" }, money(item.price))));
    }
    list.append(el("li", { className: "jg-subtotal" }, el("span", {}, "小計"), el("span", { className: "hh-price" }, money(jgPersonTotal(p.items)))));
    card.append(list);
    box.append(card);
  }
  say("totalAmount", money(slip.total));
}

function renderPay() {
  const b = settings.bank;
  const ready = b.account && b.holder;
  say("bankName", ready ? [b.name, b.code && `（代碼 ${b.code}）`].filter(Boolean).join("") : "樞理還沒填轉帳帳號，請先聯絡樞理。");
  say("bankAccount", b.account || "—");
  say("bankHolder", b.holder || "—");
  say("payAmount", money(slip.total));
  $("copyAccount").disabled = !ready;
  $("reportBtn").disabled = !ready || previewing;
  if (settings.qr) {
    $("payQr").src = settings.qr;
    $("payQr").hidden = false;
  }
}

function after(title, text) {
  $("afterStep").hidden = false;
  say("afterTitle", title);
  say("afterText", text);
}

function hideSteps() {
  for (const step of ["checkStep", "payStep", "afterStep"]) $(step).hidden = true;
}

function render() {
  hideSteps();
  if (slip.voided) return after("這張祭改單已經停用了", "如果有問題，請聯絡傳連結給您的樞理。");
  if (round) say("roundName", round.name);
  if (slip.status === JG_STATUS.pending && !(slip.total > 0)) return after("今年沒有為您家人排祭改；要做請聯絡樞理。", "");
  renderPeople();
  const s = slip.status;
  $("checkStep").hidden = false;
  $("confirmBox").hidden = s !== JG_STATUS.pending;
  $("confirmBtn").disabled = previewing;
  $("confirmedNote").hidden = s === JG_STATUS.pending;
  if (s === JG_STATUS.confirmed) {
    $("payStep").hidden = false;
    renderPay();
  }
  if (s === JG_STATUS.reported) after("已收到您的轉帳通知", `帳號末五碼 ${slip.last5}。樞理核對後會更新，再次打開這個連結就看得到。如果末五碼填錯，請直接告訴傳連結給您的樞理。`);
  if (s === JG_STATUS.paid) after("已完成付款", "感謝您，樞理已收到款項。願母娘護佑您闔家平安。");
}

async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    say("copyHint", done);
  } catch {
    prompt("請複製：", text);
  }
}

// 同一次送出到了兩次：伺服器回 repeat，當成功（J15）
async function act(button, work, msgId) {
  if (busy) return false;
  busy = true;
  button.disabled = true;
  try {
    const out = await work();
    if (out?.error === "changed") {
      await start(); // 樞理剛改了項目：重新讀，請他再看一次（J16b）
      say(msgId, "樞理剛更新了項目，請再看一次。");
      return false;
    }
    if (!out?.ok) {
      const why = { voided: "這張祭改單已經停用了。", closed: "已經過了確認截止日，請聯絡樞理。" }[out?.error];
      say(msgId, why ?? "沒有送出去，請再按一次。");
      return false;
    }
    slip = out.slip;
    render();
    return true;
  } catch {
    say(msgId, "沒有送出去（可能是網路不穩），請再按一次。");
    return false;
  } finally {
    busy = false;
    button.disabled = previewing;
  }
}

async function confirmItems() {
  if (await act($("confirmBtn"), () => store.confirm(id, slip.version), "confirmMsg")) {
    $("payTitle").focus();
    $("payStep").scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

async function report() {
  const last5 = cleanLast5($("last5").value);
  if (!last5) {
    say("reportMsg", "請填 5 個數字。");
    return $("last5").focus();
  }
  say("reportMsg", "");
  if (await act($("reportBtn"), () => store.report(id, last5, slip.version), "reportMsg")) {
    $("afterTitle").focus();
    $("afterStep").scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

async function start() {
  $("lampDemo").hidden = !store.demo;
  $("adminBar").hidden = !fromAdmin;
  if (!id) return say("loadMsg", "這個連結不完整，請再跟樞理要一次。");
  try {
    const out = await store.loadSlip(id);
    if (!out?.ok) return say("loadMsg", out?.error === "not found" ? "找不到這張祭改單，請再跟樞理要一次連結。" : "讀不到資料，請重新整理再試。");
    slip = out.slip;
    round = out.round;
    settings = out.settings;
  } catch {
    return say("loadMsg", "讀不到資料，請重新整理再試。");
  }
  say("loadMsg", "");
  render();
}

$("confirmBtn").addEventListener("click", confirmItems);
$("copyAccount").addEventListener("click", () => copy(settings.bank.account.replace(/\D/g, ""), "已複製帳號，可以貼到網路銀行。"));
$("copyAmount").addEventListener("click", () => copy(String(slip.total), "已複製金額。"));
$("reportBtn").addEventListener("click", report);
$("last5").addEventListener("keydown", (e) => {
  if (e.key === "Enter") report();
});
addEventListener("hashchange", () => location.reload());
start();
