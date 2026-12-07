// 堂慶邀請：規則和小工具（規格 docs/spec-tangqing.md、test/celebration.test.mjs）。
// 畫面：信眾 celebration.html（js/celebration-view.js）、樞理 celebration-admin.html（js/celebration-admin-view.js）。

// <celebration-rules> js/celebration.js 和 tools/celebration-sheet.gs 各一份，要一字不差（test/celebration.test.mjs C10）
const CEL_REPLY = { none: "未回覆", come: "出席", away: "不克前來" };
const CEL_GIFT_MAX = 1000000;
const CEL_PEOPLE_MAX = 20;
// 截止日 "2027-03-01"：那一天結束前都能改。today 是台灣時間的 "YYYY-MM-DD"；沒填截止日就一直能回
function celClosed(event, today) {
  return !!event.deadline && String(today) > String(event.deadline);
}
// 隨喜回報了、樞理還沒收：錢在路上
function celInTransit(inv) {
  return inv.gift > 0 && inv.received === 0;
}
// inv：{ reply, count 出席人數, gift 隨喜金額, last5, received 已收, voided }
function celAfterReply(inv, event, today, reply, count) {
  if (inv.voided || celClosed(event, today)) return null;
  if (reply === CEL_REPLY.come) {
    if (!(Number.isInteger(count) && count >= 1 && count <= CEL_PEOPLE_MAX)) return null;
    return Object.assign({}, inv, { reply: reply, count: count });
  }
  if (reply === CEL_REPLY.away) return Object.assign({}, inv, { reply: reply, count: 0 });
  return null;
}
// 隨喜只在「不克前來」之後；樞理收到了就不能再改
function celAfterGift(inv, event, amount, last5) {
  if (inv.voided || inv.reply !== CEL_REPLY.away || inv.received > 0) return null;
  if (!(Number.isInteger(amount) && amount >= 1 && amount <= CEL_GIFT_MAX)) return null;
  if (!/^\d{5}$/.test(String(last5))) return null;
  return Object.assign({}, inv, { gift: amount, last5: String(last5) });
}
// seen：樞理畫面上寫的金額，跟現在的不一樣（信眾剛改過）就不收
function celAfterReceive(inv, seen) {
  if (!celInTransit(inv) || !inv.last5 || seen !== inv.gift) return null;
  return Object.assign({}, inv, { received: inv.gift });
}
// 作廢的不能改回未收（不然作廢的邀請又有錢在路上）
function celAfterUnreceive(inv) {
  if (inv.voided || !(inv.received > 0)) return null;
  return Object.assign({}, inv, { received: 0 });
}
function celAfterVoid(inv) {
  if (inv.voided || celInTransit(inv)) return null;
  return Object.assign({}, inv, { voided: true });
}
function celAfterUnvoid(inv) {
  if (!inv.voided) return null;
  return Object.assign({}, inv, { voided: false });
}
function celGiftStatus(inv) {
  if (!(inv.gift > 0)) return "";
  return inv.received > 0 ? "已收到" : "已回報";
}
// 作廢的不算回覆；收到的錢不管作廢與否都算
function celTotals(invites) {
  const t = { homes: 0, come: 0, people: 0, away: 0, none: 0, voided: 0, giftReported: 0, giftReceived: 0 };
  invites.forEach(function (inv) {
    t.giftReported += inv.gift > 0 ? inv.gift : 0;
    t.giftReceived += inv.received > 0 ? inv.received : 0;
    if (inv.voided) {
      t.voided++;
      return;
    }
    t.homes++;
    if (inv.reply === CEL_REPLY.come) {
      t.come++;
      t.people += inv.count;
    } else if (inv.reply === CEL_REPLY.away) t.away++;
    else t.none++;
  });
  return t;
}
// 地圖連結只收 https 的 Google 地圖（規格 T22：信眾會點，不能被貼成別的網站）
const CEL_MAP_URL = /^https:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/|(www\.)?google\.com(\.tw)?\/maps([\/?]|$)|maps\.google\.com(\.tw)?([\/?]|$))\S*$/;
// 場次：名稱 40 字、時間 60 字、地點 120 字必填；截止日 YYYY-MM-DD 或空白；敬邀文字 500 字；地圖空白或 Google 地圖連結 500 字；不能像公式。不對：null
function celCleanEvent(e) {
  const s = function (v) {
    return String(v == null ? "" : v).trim();
  };
  const out = { name: s(e.name), when: s(e.when), place: s(e.place), deadline: s(e.deadline), message: s(e.message), map: s(e.map) };
  const limits = { name: 40, when: 60, place: 120, deadline: 10, message: 500, map: 500 };
  for (const k in limits) {
    if (out[k].length > limits[k] || /^[=+\-@]/.test(out[k])) return null;
  }
  if (!out.name || !out.when || !out.place) return null;
  if (out.deadline && !/^\d{4}-\d{2}-\d{2}$/.test(out.deadline)) return null;
  if (out.map && !CEL_MAP_URL.test(out.map)) return null;
  return out;
}
// </celebration-rules>

export { CEL_REPLY, CEL_GIFT_MAX, CEL_PEOPLE_MAX, celClosed, celInTransit, celAfterReply, celAfterGift, celAfterReceive, celAfterUnreceive, celAfterVoid, celAfterUnvoid, celGiftStatus, celTotals, celCleanEvent };

// 一戶的邀請連結：編號在 # 後面（不會送到網站伺服器）
export const inviteLink = (base, id, demo = false) => `${new URL("celebration.html", base).href.split(/[?#]/)[0]}${demo ? "?demo=1" : ""}#c=${encodeURIComponent(id)}`;

export function readInviteHash(hash) {
  const m = /^#?c=([A-Za-z0-9_-]{8,64})$/.exec(String(hash ?? ""));
  return m ? m[1] : null;
}

export function inviteLineShare(url, eventName) {
  const text = `慈惠道場${eventName}敬邀您蒞臨，請點連結回覆，以便道場預備席次。`;
  return `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
}

export const mapLink = (place) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;

// 地圖的三個選擇，照這個順序（規格 T21）；存的是連結本身（T24）
export const CEL_MAPS = [
  { key: "taichung", label: "台中道場", url: "https://maps.app.goo.gl/YkCHXLN9Vgut2tvp9" },
  { key: "taoyuan", label: "桃園道場", url: "https://maps.app.goo.gl/CJrRPfLH4Y8XZoVt9" },
  { key: "custom", label: "自己貼 Google 地圖連結", url: "" }
];

export const mapChoice = (url) => CEL_MAPS.find((m) => m.url && m.url === String(url ?? "").trim())?.key ?? "custom";

export const mapUrlFor = (key, pasted) => (key === "custom" ? String(pasted ?? "").trim() : (CEL_MAPS.find((m) => m.key === key)?.url ?? ""));

// 沒存地圖（舊的場次）：照舊用地址搜尋（T23）
export const eventMapLink = (event) => event.map || mapLink(event.place);

const halfWidth = (v) => String(v ?? "").trim().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

// 隨喜金額：全形、千分位逗號都認得；只收 1–1,000,000 的整數
export function cleanAmount(v) {
  const t = halfWidth(v).replace(/[,，]/g, "");
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= CEL_GIFT_MAX ? n : null;
}

export function cleanCount(v) {
  const t = halfWidth(v);
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= CEL_PEOPLE_MAX ? n : null;
}

// 回覆之後信眾頁上的感謝話（規格第 4 節）
export function thanksText(inv, event) {
  if (inv.reply === CEL_REPLY.come) return `感謝您的回覆，期待 ${event.when} 與您相聚。`;
  if (inv.received > 0) return "樞理已收到您的心意，感恩您的護持。願母娘護佑您闔家平安。";
  if (inv.gift > 0) return "已收到您的轉帳通知，樞理核對後會更新。感恩您的護持。";
  return "感謝您的回覆，願母娘護佑您闔家平安。";
}

// 台灣時間的今天 "YYYY-MM-DD"（截止日用）
export function taipeiToday(now = new Date()) {
  return new Date(now.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}
