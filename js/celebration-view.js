// 信眾的堂慶邀請（celebration.html#c=編號）：一戶一個連結。規格 docs/spec-tangqing.md T1–T8。
// 兩個一樣大的選擇：敬邀出席（填人數）／不克前來（再選要不要隨喜）→ 感謝的話；截止日前都能改。
import { createCelebrationStore } from "./celebration-store.js";
import { CEL_REPLY, celClosed, readInviteHash, eventMapLink, cleanAmount, cleanCount, thanksText } from "./celebration.js";

const $ = (id) => document.getElementById(id);
const say = (id, text) => {
  $(id).textContent = text;
};
const store = createCelebrationStore();
const id = readInviteHash(location.hash);
let invite = null;
let event = null;
let settings = null;
let today = "";
let busy = false;

const ERRORS = {
  closed: "已過回覆截止日，如需更改請聯絡樞理。",
  voided: "這個連結已經停用了。",
  storage: "這台裝置存不了（可能是私密瀏覽），請換一般視窗再試。"
};
const failText = (code) => ERRORS[code] ?? "沒有送出去，請重新整理再試一次。";

function showChoice(which) {
  $("comeBtn").setAttribute("aria-pressed", String(which === "come"));
  $("awayBtn").setAttribute("aria-pressed", String(which === "away" || which === "gift"));
  $("comeBox").hidden = which !== "come";
  $("awayBox").hidden = which !== "away";
  $("giftBox").hidden = which !== "gift";
  say("replyMsg", "");
}

function renderEvent() {
  say("eventName", event.name);
  document.title = `${event.name} — 慈惠道場`;
  say("homeTitle", `${invite.hid ? `${invite.hid}　` : ""}${invite.name} 闔家`);
  say("inviteText", event.message || "敬邀您闔家蒞臨，同沾母娘慈恩。");
  say("eventWhen", event.when);
  say("eventPlace", event.place);
  $("mapLink").href = eventMapLink(event);
  say("eventDeadline", event.deadline ? event.deadline.replaceAll("-", "/") : "—");
}

function renderBank() {
  const b = settings?.bank ?? {};
  const ready = Boolean(b.account && b.holder);
  say("bankName", ready ? [b.name, b.code && `（代碼 ${b.code}）`].filter(Boolean).join("") : "樞理還沒填轉帳帳號，請先聯絡樞理。");
  say("bankAccount", b.account || "—");
  say("bankHolder", b.holder || "—");
  $("copyAccount").disabled = !ready;
  $("giftSend").disabled = !ready;
}

function replyLine() {
  if (invite.reply === CEL_REPLY.come) return `目前的回覆：出席，共 ${invite.count} 位。`;
  if (invite.reply !== CEL_REPLY.away) return "目前的回覆：還沒回覆。";
  if (invite.received > 0) return `目前的回覆：不克前來；隨喜 ${invite.gift} 元，樞理已收到。`;
  if (invite.gift > 0) return `目前的回覆：不克前來；隨喜 ${invite.gift} 元（帳號末五碼 ${invite.last5}），等樞理核對。`;
  return "目前的回覆：不克前來。";
}

function showDone(title, text) {
  $("inviteStep").hidden = true;
  $("doneStep").hidden = false;
  say("doneTitle", title);
  say("doneText", text);
}

function render() {
  renderEvent();
  const closed = celClosed(event, today);
  if (invite.voided) {
    showDone("這個連結已經停用了", "如果有問題，請聯絡傳連結給您的樞理。");
    say("currentReply", "");
    $("changeBtn").hidden = true;
    $("closedNote").hidden = true;
    return;
  }
  if (invite.reply === CEL_REPLY.none && !closed) {
    $("doneStep").hidden = true;
    $("inviteStep").hidden = false;
    showChoice("");
    return;
  }
  showDone("感謝您的回覆", invite.reply === CEL_REPLY.none ? "回覆已經截止了。" : thanksText(invite, event));
  say("currentReply", replyLine());
  $("changeBtn").hidden = closed;
  $("closedNote").hidden = !closed;
}

// 送出、等回答；成功就換成新的邀請資料，回傳 true
async function send(button, work) {
  if (busy) return false;
  busy = true;
  button.disabled = true;
  say("replyMsg", "送出中…");
  try {
    const out = await work();
    if (!out?.ok) {
      say("replyMsg", failText(out?.error));
      return false;
    }
    invite = out.invite;
    say("replyMsg", "");
    return true;
  } catch {
    say("replyMsg", "沒有送出去（可能是網路不穩），請再按一次。");
    return false;
  } finally {
    busy = false;
    button.disabled = false;
  }
}

async function sendAway(button) {
  if (invite.reply === CEL_REPLY.away) return true;
  return send(button, () => store.reply(id, CEL_REPLY.away, 0));
}

function finish() {
  render();
  $("doneTitle").focus();
  $("doneStep").scrollIntoView({ behavior: "smooth", block: "start" });
}

async function come() {
  const count = cleanCount($("count").value);
  if (!count) {
    say("replyMsg", "請填 1～20 的人數。");
    return $("count").focus();
  }
  if (await send($("comeSend"), () => store.reply(id, CEL_REPLY.come, count))) finish();
}

async function noGift() {
  if (await sendAway($("noGiftBtn"))) finish();
}

async function wantGift() {
  if (!(await sendAway($("giftBtn")))) return;
  renderBank();
  showChoice("gift");
  $("amount").focus();
}

async function gift() {
  const amount = cleanAmount($("amount").value);
  if (!amount) {
    say("replyMsg", "請填金額（1 元以上的整數）。");
    return $("amount").focus();
  }
  const last5 = String($("last5").value).trim().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  if (!/^\d{5}$/.test(last5)) {
    say("replyMsg", "請填帳號末五碼（5 個數字）。");
    return $("last5").focus();
  }
  if (await send($("giftSend"), () => store.reportGift(id, amount, last5))) finish();
}

function change() {
  $("doneStep").hidden = true;
  $("inviteStep").hidden = false;
  if (invite.reply === CEL_REPLY.come) {
    $("count").value = String(invite.count);
    showChoice("come");
  } else showChoice("");
  $("inviteStep").scrollIntoView({ behavior: "smooth", block: "start" });
}

async function copyAccount() {
  const text = settings?.bank?.account ?? "";
  try {
    await navigator.clipboard.writeText(text);
    say("copyHint", "帳號已複製。");
  } catch {
    prompt("請複製：", text);
  }
}

async function start() {
  $("lampDemo").hidden = !store.demo;
  if (!id) return say("loadMsg", "這個連結不完整，請再跟樞理要一次。");
  try {
    const out = await store.loadInvite(id);
    if (!out?.ok) return say("loadMsg", out?.error === "not found" ? "找不到這份邀請，請再跟樞理要一次連結。" : "讀不到資料，請重新整理再試。");
    ({ invite, event, settings, today } = out);
  } catch {
    return say("loadMsg", "讀不到資料，請重新整理再試。");
  }
  say("loadMsg", "");
  $("loadMsg").hidden = true;
  if (!$("count").value) $("count").value = String(Math.min(Math.max(invite.people || 1, 1), 20));
  render();
}

$("comeBtn").addEventListener("click", () => {
  showChoice("come");
  $("count").focus();
});
$("awayBtn").addEventListener("click", () => showChoice("away"));
$("comeSend").addEventListener("click", come);
$("count").addEventListener("keydown", (e) => e.key === "Enter" && come());
$("noGiftBtn").addEventListener("click", noGift);
$("giftBtn").addEventListener("click", wantGift);
$("giftSend").addEventListener("click", gift);
$("last5").addEventListener("keydown", (e) => e.key === "Enter" && gift());
$("copyAccount").addEventListener("click", copyAccount);
$("changeBtn").addEventListener("click", change);
addEventListener("hashchange", () => location.reload());
start();
