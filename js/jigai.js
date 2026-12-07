// 祭改（一戶一個連結）：規則和小工具（規格 docs/spec-jigai.md、test/jigai.test.mjs）。
// 畫面：信眾 jigai.html（js/jigai-view.js）、樞理 jigai-admin.html（js/jigai-admin-view.js）。
import { JIEGAI_BASE, JIEGAI_ADDONS } from "./blueprint.js";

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

export { JG_ITEMS, JG_STATUS, jgItem, jgCleanItems, jgPersonTotal, jgPlanTotal, jgClosed, jgAfterPlan, jgAfterConfirm, jgAfterReport, jgAfterReceive, jgAfterUnreceive, jgAfterReturn, jgAfterVoid, jgAfterUnvoid, jgTotals, jgCleanRound };

// 每個項目做什麼的那一行小字，跟服務頁同一份（素材後台改一次兩邊都變）
const ITEM_TEXT = Object.fromEntries([[JIEGAI_BASE.id, JIEGAI_BASE.desc], ...JIEGAI_ADDONS.map((a) => [a.id, a.who])]);
export const itemNote = (id) => ITEM_TEXT[id] ?? "";
export const itemNames = (ids) => ids.map((id) => jgItem(id)?.name ?? id);

// 一戶的祭改連結：編號在 # 後面（不會送到網站伺服器）
export const jigaiLink = (base, id, demo = false) => `${new URL("jigai.html", base).href.split(/[?#]/)[0]}${demo ? "?demo=1" : ""}#j=${encodeURIComponent(id)}`;

export function readJigaiHash(hash) {
  const m = /^#?j=([A-Za-z0-9_-]{8,64})$/.exec(String(hash ?? ""));
  return m ? m[1] : null;
}

export function jigaiLineShare(url, roundName) {
  const text = `慈惠道場${roundName}：請點連結核對您家人的祭改項目。`;
  return `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
}

// 名單上的狀態（J20）
export function slipState(s) {
  if (s.voided) return "已作廢";
  if (s.status === JG_STATUS.pending) return s.total > 0 ? "未回覆" : "這次不做";
  if (s.status === JG_STATUS.confirmed) return "已確認待付款";
  return s.status;
}

// 祭改當天照這份唸（J23）：一個人一列；這次不做、作廢的不列。Excel 打開 CSV 要 BOM 才認得中文；= + - @ 開頭的前面加 ' 才不會變公式
const csvCell = (v) => {
  const t = String(v ?? "").replace(/^([=+\-@])/, "'$1");
  return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
export function rosterCsv(round, slips) {
  const rows = [["戶號", "戶名", "姓名", "生日", "時辰", "項目", "金額", "狀態"]];
  for (const s of slips) {
    if (s.voided) continue;
    for (const p of s.people) {
      if (p.items.length) rows.push([s.hid, s.name, p.name, p.birth, p.hour, itemNames(p.items).join("、"), jgPersonTotal(p.items), s.status]);
    }
  }
  return `﻿${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export const money =(n) => `${Number(n || 0).toLocaleString("en-US")} 元`;

export function cleanLast5(v) {
  const t = String(v ?? "").trim().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  return /^\d{5}$/.test(t) ? t : null;
}

// 台灣時間的今天 "YYYY-MM-DD"
export const taipeiToday = (now = new Date()) => new Date(now.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
