// 堂慶邀請 ↔ Google 試算表（規格 docs/spec-tangqing.md）。跟光明燈同一個 Apps Script 專案、同一份試算表、同一個密碼。
// 怎麼加進去：試算表「擴充功能」→「Apps Script」→ 左邊「檔案」旁的 + →「指令碼」，名字打 celebration-sheet，
// 貼上這整個檔案 → 儲存 →「部署」→「管理部署作業」→ 鉛筆 →「版本」選「新版本」→ 部署（網址不變）。
// 用到 tools/lamp-sheet.gs 的：tab、answer、cell、asText、locked、passwordProblem、readSettings、publicSettings、
// HOMES、HOME_HEADER、homeFromValues、logChange。lamp-sheet.gs 的 doGet／doPost 會先問這裡（celebrationGet、celebrationAction）。
// 分頁（第一次用到時自己建）：
//   「堂慶場次」一場一列。
//   「堂慶邀請」一戶一場一列。回覆、隨喜、收款請在網頁上改（celebration-admin.html），不要直接改試算表。
//   動作都寫到光明燈的「異動紀錄」：動作開頭是「堂慶」，狀態欄是回覆，應付欄是隨喜金額，已收欄是已收。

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

const CEL_EVENTS = "堂慶場次";
// 「地圖」後來才加（規格 T25），放最後：舊的試算表不用搬欄
const CEL_EVENT_HEADER = ["場次編號", "名稱", "時間", "地點", "截止日", "敬邀文字", "建立時間", "地圖"];
const CEL_MAP_COL = 8;
const CEL_INVITES = "堂慶邀請";
const CEL_INVITE_HEADER = ["邀請編號", "場次編號", "戶號", "戶名", "人數", "回覆", "出席人數", "隨喜金額", "帳號末五碼", "回報時間", "已收金額", "收款時間", "作廢時間", "回覆時間"];
const CEL_COL = {};
CEL_INVITE_HEADER.forEach((h, i) => (CEL_COL[h] = i + 1));

function celToday() {
  return Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy-MM-dd");
}

function celNumber(v) {
  const n = Number(String(v || "").replace(/[^\d]/g, ""));
  return isFinite(n) && n > 0 ? n : 0;
}

function celEventFromValues(v) {
  return { id: v[0], name: v[1], when: v[2], place: v[3], deadline: v[4], message: v[5], map: v[CEL_MAP_COL - 1] || "" };
}

function celInviteFromValues(v) {
  const get = (h) => v[CEL_COL[h] - 1];
  return {
    id: get("邀請編號"),
    eventId: get("場次編號"),
    hid: get("戶號"),
    name: get("戶名"),
    people: celNumber(get("人數")),
    reply: get("回覆") || CEL_REPLY.none,
    count: celNumber(get("出席人數")),
    gift: celNumber(get("隨喜金額")),
    last5: get("帳號末五碼"),
    received: celNumber(get("已收金額")),
    voided: !!get("作廢時間"),
    repliedAt: get("回覆時間"),
    reportedAt: get("回報時間")
  };
}

function celRows(name, header) {
  const sheet = tab(name, header);
  const last = sheet.getLastRow();
  return { sheet: sheet, rows: last > 1 ? sheet.getRange(2, 1, last - 1, header.length).getDisplayValues() : [] };
}

function celEvents() {
  return celRows(CEL_EVENTS, CEL_EVENT_HEADER).rows.map(celEventFromValues).filter((e) => e.id);
}

function celEvent(id) {
  return celEvents().filter((e) => e.id === id)[0] || null;
}

// 找邀請在第幾列；沒有：0
function celInviteRow(sheet, id) {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(String(id || ""))) return 0;
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  const hit = sheet.getRange(2, 1, last - 1, 1).createTextFinder(String(id)).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : 0;
}

function celInviteAt(sheet, row) {
  return celInviteFromValues(sheet.getRange(row, 1, 1, CEL_INVITE_HEADER.length).getDisplayValues()[0]);
}

function celLog(action, before, after, note) {
  const shape = (x) => ({ hid: x.hid, id: x.id, status: x.reply, total: x.gift, paid: x.received });
  logChange("堂慶" + action, shape(before), shape(after), note);
}

function celebrationGet(p) {
  if (!p || p.action !== "celebration") return null;
  const sheet = tab(CEL_INVITES, CEL_INVITE_HEADER);
  const row = celInviteRow(sheet, p.id);
  if (!row) return answer({ ok: false, error: "not found" });
  const invite = celInviteAt(sheet, row);
  const event = celEvent(invite.eventId);
  if (!event) return answer({ ok: false, error: "not found" });
  return answer({ ok: true, invite: invite, event: event, today: celToday(), settings: publicSettings(readSettings()) });
}

function celebrationAction(data) {
  const a = data.action;
  if (a === "celebrationReply") return celReply(data);
  if (a === "celebrationGift") return celGift(data);
  if (a === "celebrationEvents") return celWithPassword(data, () => answer({ ok: true, events: celEvents() }));
  if (a === "celebrationSaveEvent") return celWithPassword(data, () => celSaveEvent(data));
  if (a === "celebrationInviteAll") return celWithPassword(data, () => celInviteAll(data));
  if (a === "celebrationList") return celWithPassword(data, () => celList(data));
  if (a === "celebrationReceive") return celReceive(data);
  if (a === "celebrationVoid") return celVoid(data);
  return null;
}

function celWithPassword(data, work) {
  return locked(() => {
    const problem = passwordProblem(data.password);
    if (problem) return answer({ ok: false, error: problem });
    return work();
  });
}

// 改一份邀請：rule(before, event) 回傳 null = 現在不能這樣做
function celChange(data, opts) {
  return locked(() => {
    if (opts.password) {
      const problem = passwordProblem(data.password);
      if (problem) return answer({ ok: false, error: problem });
    }
    const sheet = tab(CEL_INVITES, CEL_INVITE_HEADER);
    const row = celInviteRow(sheet, data.id);
    if (!row) return answer({ ok: false, error: "not found" });
    const before = celInviteAt(sheet, row);
    const event = celEvent(before.eventId) || {};
    const next = opts.rule(before, event);
    if (!next) {
      const why = before.voided ? "voided" : opts.closedError && celClosed(event, celToday()) ? "closed" : "state";
      return answer({ ok: false, error: why });
    }
    const same = ["reply", "count", "gift", "last5", "received", "voided"].every((k) => next[k] === before[k]);
    if (!same) {
      const set = (h, v) => sheet.getRange(row, CEL_COL[h]).setValue(v);
      set("回覆", next.reply === CEL_REPLY.none ? "" : next.reply);
      set("出席人數", next.count || "");
      set("隨喜金額", next.gift || "");
      set("帳號末五碼", next.last5 ? "'" + next.last5 : "");
      set("已收金額", next.received || "");
      if (next.voided !== before.voided) set("作廢時間", next.voided ? new Date() : "");
      if (opts.stamp) {
        const s = opts.stamp(next);
        set(s[0], s[1]);
      }
      celLog(opts.action, before, next, opts.note ? opts.note(before, next) : "");
      SpreadsheetApp.flush();
    }
    return answer({ ok: true, invite: celInviteAt(sheet, row) });
  });
}

function celReply(data) {
  const reply = String(data.reply || "");
  const count = Number(data.count);
  return celChange(data, {
    action: "回覆",
    closedError: true,
    stamp: () => ["回覆時間", new Date()],
    rule: (inv, event) => celAfterReply(inv, event, celToday(), reply, count),
    note: (b, n) => (n.reply === CEL_REPLY.come ? n.count + " 位" : "")
  });
}

function celGift(data) {
  return celChange(data, {
    action: "隨喜回報",
    stamp: () => ["回報時間", new Date()],
    rule: (inv, event) => celAfterGift(inv, event, Number(data.amount), String(data.last5 || "")),
    note: (b, n) => "末五碼 " + n.last5
  });
}

function celReceive(data) {
  const receive = data.received === true;
  return celChange(data, {
    password: true,
    action: receive ? "隨喜已收到" : "隨喜改回未收",
    stamp: (n) => ["收款時間", n.received ? new Date() : ""],
    rule: receive ? (inv) => celAfterReceive(inv, Number(data.seen)) : celAfterUnreceive
  });
}

function celVoid(data) {
  return celChange(data, { password: true, action: data.voided === false ? "取消作廢" : "作廢", rule: data.voided === false ? celAfterUnvoid : celAfterVoid });
}

// 新增或修改一場（有 id 就是改）
function celSaveEvent(data) {
  const clean = celCleanEvent(data.event || {});
  if (!clean) return answer({ ok: false, error: "invalid" });
  const t = celRows(CEL_EVENTS, CEL_EVENT_HEADER);
  const values = [cell(clean.name), cell(clean.when), cell(clean.place), asText(clean.deadline), cell(clean.message)];
  const map = cell(clean.map);
  if (!t.sheet.getRange(1, CEL_MAP_COL).getDisplayValue()) t.sheet.getRange(1, CEL_MAP_COL).setValue(CEL_EVENT_HEADER[CEL_MAP_COL - 1]);
  const id = String((data.event && data.event.id) || "");
  if (id) {
    const at = t.rows.map((r) => r[0]).indexOf(id);
    if (at < 0) return answer({ ok: false, error: "not found" });
    t.sheet.getRange(at + 2, 2, 1, 5).setValues([values]);
    t.sheet.getRange(at + 2, CEL_MAP_COL).setValue(map);
    SpreadsheetApp.flush();
    return answer({ ok: true, event: celEvent(id) });
  }
  const fresh = "E" + Utilities.getUuid().replace(/-/g, "").slice(0, 11);
  t.sheet.appendRow([fresh].concat(values, [new Date(), map]));
  SpreadsheetApp.flush();
  return answer({ ok: true, event: celEvent(fresh) });
}

// 光明燈名單裡沒作廢的戶，這一場還沒有邀請的，各做一份（按幾次都不會重複）
function celInviteAll(data) {
  const event = celEvent(String(data.eventId || ""));
  if (!event) return answer({ ok: false, error: "not found" });
  const homes = celRows(HOMES, HOME_HEADER).rows.map(homeFromValues).filter((h) => h.id && !h.voided);
  const inv = celRows(CEL_INVITES, CEL_INVITE_HEADER);
  const have = {};
  inv.rows.forEach((r) => {
    if (r[CEL_COL["場次編號"] - 1] === event.id) have[r[CEL_COL["戶號"] - 1] || r[CEL_COL["戶名"] - 1]] = true;
  });
  const rows = [];
  homes.forEach((h) => {
    const key = h.hid || h.name;
    if (have[key]) return;
    have[key] = true;
    const row = CEL_INVITE_HEADER.map(() => "");
    row[CEL_COL["邀請編號"] - 1] = Utilities.getUuid().replace(/-/g, "").slice(0, 20);
    row[CEL_COL["場次編號"] - 1] = event.id;
    row[CEL_COL["戶號"] - 1] = h.hid;
    row[CEL_COL["戶名"] - 1] = cell(h.name);
    row[CEL_COL["人數"] - 1] = h.people || "";
    rows.push(row);
  });
  if (rows.length) inv.sheet.getRange(inv.sheet.getLastRow() + 1, 1, rows.length, CEL_INVITE_HEADER.length).setValues(rows);
  SpreadsheetApp.flush();
  return answer({ ok: true, made: rows.length });
}

function celList(data) {
  const event = celEvent(String(data.eventId || ""));
  if (!event) return answer({ ok: false, error: "not found" });
  const invites = celRows(CEL_INVITES, CEL_INVITE_HEADER).rows.map(celInviteFromValues).filter((x) => x.id && x.eventId === event.id);
  return answer({ ok: true, event: event, invites: invites, today: celToday() });
}
