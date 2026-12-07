// 祭改 ↔ Google 試算表（規格 docs/spec-jigai.md）。跟光明燈同一個 Apps Script 專案、同一份試算表、同一個密碼。
// 怎麼加進去：試算表「擴充功能」→「Apps Script」→ 左邊「檔案」旁的 + →「指令碼」，名字打 jigai-sheet，
// 貼上這整個檔案 → 儲存 →「部署」→「管理部署作業」→ 鉛筆 →「版本」選「新版本」→ 部署（網址不變）。
// 用到 tools/lamp-sheet.gs 的：tab、answer、cell、asText、locked、passwordProblem、readSettings、publicSettings、
// HOMES、HOME_HEADER、homeFromValues、LINES、LINE_HEADER、logChange。lamp-sheet.gs 的 doGet／doPost 會先問這裡（jigaiGet、jigaiAction）。
// 分頁（第一次用到時自己建）：祭改場次、祭改單、祭改明細。

// <jigai-rules> js/jigai.js 和 tools/jigai-sheet.gs 各一份，要一字不差（test/jigai.test.mjs J27）
const JG_ITEMS = [
  { id: "base", name: "祭改", price: 700 },
  { id: "qihuanfu", name: "祈還福", price: 800 },
  { id: "buyun", name: "補運", price: 300 },
  { id: "bujiayun", name: "補家運", price: 300 },
  { id: "bukaoyun", name: "補考運", price: 300 },
  { id: "bucaiku", name: "補財庫", price: 1100 }
];
const JG_STATUS = { pending: "未確認", confirmed: "已確認", reported: "已回報", paid: "已收款" };
function jgItem(id) {
  return JG_ITEMS.find(function (i) {
    return i.id === id;
  }) || null;
}
// 一個人的項目：[] = 這次不做；有做就一定有基本祭改；照價目順序、不重複。不對：null
function jgCleanItems(ids) {
  if (!Array.isArray(ids)) return null;
  for (let k = 0; k < ids.length; k++) if (!jgItem(ids[k])) return null;
  const out = JG_ITEMS.filter(function (i) {
    return ids.indexOf(i.id) >= 0;
  }).map(function (i) {
    return i.id;
  });
  if (out.length && out[0] !== "base") return null;
  return out;
}
function jgPersonTotal(ids) {
  return ids.reduce(function (sum, id) {
    return sum + jgItem(id).price;
  }, 0);
}
function jgPlanTotal(plan) {
  return plan.reduce(function (sum, p) {
    return sum + jgPersonTotal(p.items);
  }, 0);
}
// 截止日 "2027-02-10"：那一天結束前都能確認；沒填就一直能
function jgClosed(round, today) {
  return !!round.deadline && String(today) > String(round.deadline);
}
// slip：{ status, total 應付, last5, received 已收, voided, version 資料版本 }
function jgAfterPlan(slip, total) {
  if (slip.voided || slip.status !== JG_STATUS.pending) return null;
  return Object.assign({}, slip, { total: total, version: slip.version + 1 });
}
// version：信眾畫面上看到的資料版本；跟現在的不一樣（樞理剛改過）就不收
function jgAfterConfirm(slip, round, today, version) {
  if (slip.voided || slip.status !== JG_STATUS.pending || jgClosed(round, today)) return null;
  if (version !== slip.version || !(slip.total > 0)) return null;
  return Object.assign({}, slip, { status: JG_STATUS.confirmed });
}
function jgAfterReport(slip, last5, version) {
  if (slip.voided || slip.status !== JG_STATUS.confirmed || version !== slip.version) return null;
  if (!/^\d{5}$/.test(String(last5))) return null;
  return Object.assign({}, slip, { status: JG_STATUS.reported, last5: String(last5) });
}
// seen：樞理畫面上寫的金額
function jgAfterReceive(slip, seen) {
  if (slip.voided || slip.status !== JG_STATUS.reported || seen !== slip.total) return null;
  return Object.assign({}, slip, { status: JG_STATUS.paid, received: slip.total });
}
function jgAfterUnreceive(slip) {
  if (slip.voided || slip.status !== JG_STATUS.paid) return null;
  return Object.assign({}, slip, { status: JG_STATUS.reported, received: 0 });
}
// 退回重新確認：末五碼留著；版本加一，信眾手上舊的畫面不能再回報
function jgAfterReturn(slip) {
  if (slip.voided || (slip.status !== JG_STATUS.confirmed && slip.status !== JG_STATUS.reported)) return null;
  return Object.assign({}, slip, { status: JG_STATUS.pending, version: slip.version + 1 });
}
// 錢在路上或收過的不能作廢
function jgAfterVoid(slip) {
  if (slip.voided || slip.status === JG_STATUS.reported || slip.status === JG_STATUS.paid) return null;
  return Object.assign({}, slip, { voided: true });
}
function jgAfterUnvoid(slip) {
  if (!slip.voided) return null;
  return Object.assign({}, slip, { voided: false });
}
// slips：每張帶 people [{ items }]。作廢的不算戶數；收到的錢不管作廢與否都算；項目人數只算確認以後的
function jgTotals(slips) {
  const t = { homes: 0, pending: 0, confirmed: 0, reported: 0, paid: 0, nothing: 0, voided: 0, due: 0, reportedSum: 0, receivedSum: 0, items: {} };
  JG_ITEMS.forEach(function (i) {
    t.items[i.id] = 0;
  });
  slips.forEach(function (s) {
    t.receivedSum += s.received > 0 ? s.received : 0;
    if (s.voided) {
      t.voided++;
      return;
    }
    t.homes++;
    t.due += s.total;
    if (s.status === JG_STATUS.pending) {
      if (s.total > 0) t.pending++;
      else t.nothing++;
      return;
    }
    if (s.status === JG_STATUS.confirmed) t.confirmed++;
    if (s.status === JG_STATUS.reported) {
      t.reported++;
      t.reportedSum += s.total;
    }
    if (s.status === JG_STATUS.paid) t.paid++;
    (s.people || []).forEach(function (p) {
      p.items.forEach(function (id) {
        if (id in t.items) t.items[id]++;
      });
    });
  });
  return t;
}
// 一期：名稱 40 字、祭改日期 60 字必填；截止日 YYYY-MM-DD 或空白；不能像公式。不對：null
function jgCleanRound(r) {
  const s = function (v) {
    return String(v == null ? "" : v).trim();
  };
  const out = { name: s(r.name), date: s(r.date), deadline: s(r.deadline) };
  const limits = { name: 40, date: 60, deadline: 10 };
  for (const k in limits) {
    if (out[k].length > limits[k] || /^[=+\-@]/.test(out[k])) return null;
  }
  if (!out.name || !out.date) return null;
  if (out.deadline && !/^\d{4}-\d{2}-\d{2}$/.test(out.deadline)) return null;
  return out;
}
// </jigai-rules>

const JG_ROUNDS = "祭改場次";
const JG_ROUND_HEADER = ["場次編號", "名稱", "祭改日期", "截止日", "建立時間"];
const JG_SLIPS = "祭改單";
const JG_SLIP_HEADER = ["祭改單編號", "場次編號", "戶號", "戶名", "狀態", "應付金額", "確認時間", "付款方式", "帳號末五碼", "回報時間", "已收金額", "收款時間", "作廢時間", "資料版本"];
const JG_SLIP_COL = {};
JG_SLIP_HEADER.forEach((h, i) => (JG_SLIP_COL[h] = i + 1));
// 一個人一列；項目用「、」接起來（樞理在試算表上看得懂），空白 = 這次不做
const JG_PEOPLE = "祭改明細";
const JG_PEOPLE_HEADER = ["祭改單編號", "順序", "uid", "姓名", "生日", "時辰", "項目", "金額"];

function jgToday() {
  return Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy-MM-dd");
}

function jgNumber(v) {
  const n = Number(String(v || "").replace(/[^\d]/g, ""));
  return isFinite(n) && n > 0 ? n : 0;
}

function jgRows(name, header) {
  const sheet = tab(name, header);
  const last = sheet.getLastRow();
  return { sheet: sheet, rows: last > 1 ? sheet.getRange(2, 1, last - 1, header.length).getDisplayValues() : [] };
}

function jgRounds() {
  return jgRows(JG_ROUNDS, JG_ROUND_HEADER)
    .rows.map((v) => ({ id: v[0], name: v[1], date: v[2], deadline: v[3] }))
    .filter((r) => r.id);
}

function jgRound(id) {
  return jgRounds().filter((r) => r.id === id)[0] || null;
}

function jgSlipFromValues(v) {
  const get = (h) => v[JG_SLIP_COL[h] - 1];
  return {
    id: get("祭改單編號"),
    roundId: get("場次編號"),
    hid: get("戶號"),
    name: get("戶名"),
    status: get("狀態") || JG_STATUS.pending,
    total: jgNumber(get("應付金額")),
    last5: String(get("帳號末五碼") || "").replace(/^'/, ""),
    received: jgNumber(get("已收金額")),
    voided: !!get("作廢時間"),
    version: jgNumber(get("資料版本")) || 1,
    confirmedAt: get("確認時間"),
    reportedAt: get("回報時間")
  };
}

function jgItemIds(text) {
  return String(text || "")
    .split("、")
    .map((name) => JG_ITEMS.filter((i) => i.name === name.trim())[0])
    .filter(Boolean)
    .map((i) => i.id);
}

function jgItemText(ids) {
  return ids.map((id) => jgItem(id).name).join("、");
}

// 每張單的人：{ 祭改單編號: [{ row, uid, name, birth, hour, items }] }，照順序
function jgPeopleBySlip() {
  const t = jgRows(JG_PEOPLE, JG_PEOPLE_HEADER);
  const out = {};
  t.rows.forEach((v, i) => {
    if (!v[0]) return;
    (out[v[0]] = out[v[0]] || []).push({ row: i + 2, order: Number(v[1]) || 0, uid: v[2], name: v[3], birth: v[4], hour: v[5], items: jgItemIds(v[6]) });
  });
  for (const k in out) out[k].sort((a, b) => a.order - b.order);
  return { sheet: t.sheet, bySlip: out };
}

function jgPublicPeople(people) {
  return (people || []).map((p) => ({ uid: p.uid, name: p.name, birth: p.birth, hour: p.hour, items: p.items }));
}

function jgSlipRow(sheet, id) {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(String(id || ""))) return 0;
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  const hit = sheet.getRange(2, 1, last - 1, 1).createTextFinder(String(id)).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : 0;
}

function jgSlipAt(sheet, row) {
  return jgSlipFromValues(sheet.getRange(row, 1, 1, JG_SLIP_HEADER.length).getDisplayValues()[0]);
}

function jgWithPeople(slip) {
  return Object.assign({}, slip, { people: jgPublicPeople(jgPeopleBySlip().bySlip[slip.id]) });
}

function jgLog(action, before, after, note) {
  const shape = (x) => ({ hid: x.hid, id: x.id, status: x.status, total: x.total, paid: x.received });
  logChange("祭改" + action, before ? shape(before) : null, shape(after), note);
}

function jigaiGet(p) {
  if (!p || p.action !== "jigai") return null;
  const sheet = tab(JG_SLIPS, JG_SLIP_HEADER);
  const row = jgSlipRow(sheet, p.id);
  if (!row) return answer({ ok: false, error: "not found" });
  const slip = jgSlipAt(sheet, row);
  const round = jgRound(slip.roundId);
  if (!round) return answer({ ok: false, error: "not found" });
  return answer({ ok: true, slip: jgWithPeople(slip), round: round, today: jgToday(), settings: publicSettings(readSettings()) });
}

function jigaiAction(data) {
  const a = data.action;
  if (a === "jigaiConfirm") return jgConfirm(data);
  if (a === "jigaiReport") return jgReport(data);
  if (a === "jigaiRounds") return jgWithPassword(data, () => answer({ ok: true, rounds: jgRounds() }));
  if (a === "jigaiSaveRound") return jgWithPassword(data, () => jgSaveRound(data));
  if (a === "jigaiMakeAll") return jgWithPassword(data, () => jgMakeAll(data));
  if (a === "jigaiList") return jgWithPassword(data, () => jgList(data));
  if (a === "jigaiPlan") return jgPlan(data);
  if (a === "jigaiReceive") return jgReceive(data);
  if (a === "jigaiReturn") return jgChange(data, { password: true, action: "退回重新確認", rule: jgAfterReturn });
  if (a === "jigaiVoid") return jgChange(data, { password: true, action: data.voided === false ? "取消作廢" : "作廢", rule: data.voided === false ? jgAfterUnvoid : jgAfterVoid });
  return null;
}

function jgWithPassword(data, work) {
  return locked(() => {
    const problem = passwordProblem(data.password);
    if (problem) return answer({ ok: false, error: problem });
    return work();
  });
}

// 改一張單：rule(before, round) 回傳 null = 現在不能這樣做。
// repeat(before)：信眾同一次送出到了兩次（第一次其實成功了）→ 照樣回 ok
// checkVersion：信眾送來他看到的資料版本；樞理剛改過就回 changed，信眾頁重新讀
function jgChange(data, opts) {
  return locked(() => {
    if (opts.password) {
      const problem = passwordProblem(data.password);
      if (problem) return answer({ ok: false, error: problem });
    }
    const sheet = tab(JG_SLIPS, JG_SLIP_HEADER);
    const row = jgSlipRow(sheet, data.id);
    if (!row) return answer({ ok: false, error: "not found" });
    const before = jgSlipAt(sheet, row);
    const round = jgRound(before.roundId) || {};
    if (opts.repeat && opts.repeat(before)) return answer({ ok: true, repeat: true, slip: jgWithPeople(before) });
    if (before.voided && !opts.password) return answer({ ok: false, error: "voided" });
    if (opts.checkVersion && Number(data.version) !== before.version) return answer({ ok: false, error: "changed" });
    const next = opts.rule(before, round);
    if (next === "invalid") return answer({ ok: false, error: "invalid" });
    if (!next) {
      const why = before.voided ? "voided" : opts.closedError && jgClosed(round, jgToday()) ? "closed" : "state";
      return answer({ ok: false, error: why });
    }
    const set = (h, v) => sheet.getRange(row, JG_SLIP_COL[h]).setValue(v);
    set("狀態", next.status);
    set("應付金額", next.total);
    set("帳號末五碼", next.last5 ? "'" + next.last5 : "");
    set("已收金額", next.received || "");
    set("資料版本", next.version);
    if (next.voided !== before.voided) set("作廢時間", next.voided ? new Date() : "");
    if (opts.stamp) {
      const s = opts.stamp(next);
      set(s[0], s[1]);
    }
    if (opts.extra) opts.extra();
    jgLog(opts.action, before, next, opts.note ? opts.note(before, next) : "");
    SpreadsheetApp.flush();
    return answer({ ok: true, slip: jgWithPeople(jgSlipAt(sheet, row)) });
  });
}

function jgConfirm(data) {
  return jgChange(data, {
    action: "確認",
    checkVersion: true,
    closedError: true,
    repeat: (s) => !s.voided && s.status === JG_STATUS.confirmed && Number(data.version) === s.version,
    stamp: () => ["確認時間", new Date()],
    rule: (s, round) => jgAfterConfirm(s, round, jgToday(), Number(data.version))
  });
}

function jgReport(data) {
  const last5 = String(data.last5 || "");
  return jgChange(data, {
    action: "回報轉帳",
    checkVersion: true,
    repeat: (s) => !s.voided && s.status === JG_STATUS.reported && s.last5 === last5 && Number(data.version) === s.version,
    stamp: () => ["回報時間", new Date()],
    rule: (s) => jgAfterReport(s, last5, Number(data.version)),
    note: (b, n) => "末五碼 " + n.last5
  });
}

function jgReceive(data) {
  const receive = data.received === true;
  return jgChange(data, {
    password: true,
    action: receive ? "已收到" : "改回未收",
    stamp: (n) => ["收款時間", n.received ? new Date() : ""],
    rule: receive ? (s) => jgAfterReceive(s, Number(data.seen)) : jgAfterUnreceive
  });
}

// 樞理替每個人排項目：plan [{ uid, items }]，沒列到的人不變。金額照這裡的價目算，網頁送的數字不理
function jgPlan(data) {
  const plan = Array.isArray(data.plan) ? data.plan : null;
  let people = null;
  let changes = null;
  return jgChange(data, {
    password: true,
    action: "排項目",
    rule: (s) => {
      if (!plan) return null;
      const all = jgPeopleBySlip();
      people = all.bySlip[s.id] || [];
      changes = [];
      for (let k = 0; k < plan.length; k++) {
        const who = people.filter((p) => p.uid === String(plan[k] && plan[k].uid))[0];
        const items = jgCleanItems(plan[k] && plan[k].items);
        if (!who || !items) return "invalid";
        who.items = items;
        changes.push(who);
      }
      return jgAfterPlan(s, jgPlanTotal(people));
    },
    extra: () => {
      const sheet = tab(JG_PEOPLE, JG_PEOPLE_HEADER);
      changes.forEach((p) => sheet.getRange(p.row, 7, 1, 2).setValues([[jgItemText(p.items), jgPersonTotal(p.items) || ""]]));
    },
    note: (b, n) => b.total + " → " + n.total
  });
}

// 新增或修改一期（有 id 就是改）
function jgSaveRound(data) {
  const clean = jgCleanRound(data.round || {});
  if (!clean) return answer({ ok: false, error: "invalid" });
  const t = jgRows(JG_ROUNDS, JG_ROUND_HEADER);
  const values = [cell(clean.name), cell(clean.date), asText(clean.deadline)];
  const id = String((data.round && data.round.id) || "");
  if (id) {
    const at = t.rows.map((r) => r[0]).indexOf(id);
    if (at < 0) return answer({ ok: false, error: "not found" });
    t.sheet.getRange(at + 2, 2, 1, 3).setValues([values]);
    SpreadsheetApp.flush();
    return answer({ ok: true, round: jgRound(id) });
  }
  const fresh = "J" + Utilities.getUuid().replace(/-/g, "").slice(0, 11);
  t.sheet.appendRow([fresh].concat(values, [new Date()]));
  SpreadsheetApp.flush();
  return answer({ ok: true, round: jgRound(fresh) });
}

// 光明燈名單裡的人（家戶明細的光明燈列，一個人只算一次）：{ 家戶編號: [{ order, uid, name, birth, hour }] }
function jgLampPeople() {
  const out = {};
  const seen = {};
  jgRows(LINES, LINE_HEADER).rows.forEach((r) => {
    if (r[7] !== "光明燈" || !r[0]) return;
    const key = r[0] + "|" + (r[11] || r[1]);
    if (seen[key]) return;
    seen[key] = true;
    (out[r[0]] = out[r[0]] || []).push({ order: Number(r[1]) || 0, uid: r[11] || r[1], name: r[2], birth: r[3], hour: r[4] });
  });
  for (const k in out) out[k].sort((a, b) => a.order - b.order);
  return out;
}

// 光明燈名單裡沒作廢的戶，這一期還沒有單的，各做一張；每個人預設基本祭改（按幾次都不會重複；新加的戶再按一次就補上）
function jgMakeAll(data) {
  const round = jgRound(String(data.roundId || ""));
  if (!round) return answer({ ok: false, error: "not found" });
  const homes = jgRows(HOMES, HOME_HEADER).rows.map(homeFromValues).filter((h) => h.id && !h.voided);
  const lampPeople = jgLampPeople();
  const slips = jgRows(JG_SLIPS, JG_SLIP_HEADER);
  const have = {};
  slips.rows.forEach((r) => {
    if (r[JG_SLIP_COL["場次編號"] - 1] === round.id) have[r[JG_SLIP_COL["戶號"] - 1] || r[JG_SLIP_COL["戶名"] - 1]] = true;
  });
  const base = [jgItem("base").id];
  const slipRows = [];
  const peopleRows = [];
  homes.forEach((h) => {
    const key = h.hid || h.name;
    const people = lampPeople[h.id] || [];
    if (have[key] || !people.length) return;
    have[key] = true;
    const id = Utilities.getUuid().replace(/-/g, "").slice(0, 20);
    const row = JG_SLIP_HEADER.map(() => "");
    row[JG_SLIP_COL["祭改單編號"] - 1] = id;
    row[JG_SLIP_COL["場次編號"] - 1] = round.id;
    row[JG_SLIP_COL["戶號"] - 1] = h.hid;
    row[JG_SLIP_COL["戶名"] - 1] = cell(h.name);
    row[JG_SLIP_COL["狀態"] - 1] = JG_STATUS.pending;
    row[JG_SLIP_COL["應付金額"] - 1] = jgPersonTotal(base) * people.length;
    row[JG_SLIP_COL["資料版本"] - 1] = 1;
    slipRows.push(row);
    people.forEach((p, i) => peopleRows.push([id, i + 1, p.uid, cell(p.name), asText(p.birth), cell(p.hour), jgItemText(base), jgPersonTotal(base)]));
  });
  if (slipRows.length) slips.sheet.getRange(slips.sheet.getLastRow() + 1, 1, slipRows.length, JG_SLIP_HEADER.length).setValues(slipRows);
  if (peopleRows.length) {
    const ps = tab(JG_PEOPLE, JG_PEOPLE_HEADER);
    ps.getRange(ps.getLastRow() + 1, 1, peopleRows.length, JG_PEOPLE_HEADER.length).setValues(peopleRows);
  }
  slipRows.forEach((r) => jgLog("做單", null, jgSlipFromValues(r), ""));
  SpreadsheetApp.flush();
  return answer({ ok: true, made: slipRows.length });
}

function jgList(data) {
  const round = jgRound(String(data.roundId || ""));
  if (!round) return answer({ ok: false, error: "not found" });
  const bySlip = jgPeopleBySlip().bySlip;
  const slips = jgRows(JG_SLIPS, JG_SLIP_HEADER)
    .rows.map(jgSlipFromValues)
    .filter((s) => s.id && s.roundId === round.id)
    .map((s) => Object.assign(s, { people: jgPublicPeople(bySlip[s.id]) }));
  return answer({ ok: true, round: round, slips: slips, today: jgToday() });
}
