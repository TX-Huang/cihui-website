// 堂慶後端（tools/celebration-sheet.gs）用假的試算表真的跑，跟試用模式（js/celebration-store.js）跑同一組情境，
// 每一步的結果和名單要一樣（同光明燈 test/lamp-sheet-run.test.mjs 的做法）。規格 docs/spec-tangqing.md T9–T19。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../js/lamp-store.js";
import { createCelebrationStore } from "../js/celebration-store.js";
import { loadScript } from "./fake-sheet.mjs";

const home = (hid, n) => ({
  hid,
  name: `${hid}家`,
  address: "某地",
  people: Array.from({ length: n }, (_, i) => ({ name: `${hid}-${i}`, birth: "56.01.05", hour: "巳", zodiac: "", address: "某地", lamps: [{ name: "身體健康", size: "big" }], jigai: [] }))
});

function sheetApi(day) {
  const gs = loadScript({ today: () => day.value });
  const p = "pw";
  return {
    gs,
    day,
    importHomes: (homes) => gs.post({ action: "importHouseholds", password: p, households: homes }),
    voidHome: (id) => gs.post({ action: "voidHousehold", password: p, id }),
    saveEvent: (e) => gs.post({ action: "celebrationSaveEvent", password: p, event: e }),
    events: (pw = p) => gs.post({ action: "celebrationEvents", password: pw }),
    inviteAll: (eventId) => gs.post({ action: "celebrationInviteAll", password: p, eventId }),
    list: (eventId) => gs.post({ action: "celebrationList", password: p, eventId }),
    load: (id) => gs.get({ action: "celebration", id }),
    reply: (id, reply, count) => gs.post({ action: "celebrationReply", id, reply, count }),
    gift: (id, amount, last5) => gs.post({ action: "celebrationGift", id, amount, last5 }),
    receive: (id, received, seen) => gs.post({ action: "celebrationReceive", password: p, id, received, seen }),
    voidInvite: (id, voided) => gs.post({ action: "celebrationVoid", password: p, id, voided })
  };
}

function demoApi(day) {
  const box = new Map();
  const storage = { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
  const lamp = createStore({ url: "", storage });
  const s = createCelebrationStore({ url: "", storage, today: () => day.value });
  const p = "1234";
  return {
    day,
    importHomes: (homes) => lamp.importHouseholds(p, homes),
    voidHome: (id) => lamp.voidHousehold(p, id),
    saveEvent: (e) => s.saveEvent(p, e),
    events: (pw = p) => s.listEvents(pw),
    inviteAll: (eventId) => s.inviteAll(p, eventId),
    list: (eventId) => s.listInvites(p, eventId),
    load: (id) => s.loadInvite(id),
    reply: (id, reply, count) => s.reply(id, reply, count),
    gift: (id, amount, last5) => s.reportGift(id, amount, last5),
    receive: (id, received, seen) => s.markReceived(p, id, received, seen),
    voidInvite: (id, voided) => s.voidInvite(p, id, voided)
  };
}

const TAOYUAN = "https://maps.app.goo.gl/CJrRPfLH4Y8XZoVt9";
const EVENT = { name: "116 年堂慶", when: "116 年 3 月 14 日（日）上午 10 點", place: "桃園市桃園區民生路878號", deadline: "2027-03-01", message: "敬邀闔家蒞臨", map: TAOYUAN };

async function scenario(api) {
  const steps = [];
  const pick = ({ hid, name, people, reply, count, gift, last5, received, voided }) => [hid, name, people, reply, count, gift, last5, received, voided];
  let eventId = "";
  const snap = async (label, out) => {
    const listed = eventId ? await api.list(eventId) : { invites: [] };
    steps.push([label, out?.ok ?? null, out?.error ?? null, (listed.invites ?? []).map(pick).sort()]);
  };
  const homes = await api.importHomes([home("H001", 3), home("H002", 2), home("H003", 1), home("H004", 1)]);
  const lampId = Object.fromEntries(homes.made.map((m) => [m.hid, m.id]));
  await api.voidHome(lampId.H004);
  await snap("密碼錯：不給場次", await api.events("wrong"));
  await snap("場次資料不對：不收", await api.saveEvent({ ...EVENT, name: "" }));
  const made = await api.saveEvent(EVENT);
  eventId = made.event.id;
  await snap("建一場", made);
  await snap("地圖不是 Google 地圖：不收", await api.saveEvent({ ...EVENT, id: eventId, map: "https://evil.com/maps" }));
  await snap("改場次", await api.saveEvent({ ...EVENT, id: eventId, place: "台中市沙鹿區保成路120巷36-6號" }));
  await snap("替所有戶做邀請（作廢的光明燈戶不算）", await api.inviteAll(eventId));
  await snap("再按一次：不重複", await api.inviteAll(eventId));
  const ids = Object.fromEntries((await api.list(eventId)).invites.map((x) => [x.hid, x.id]));
  const loaded = await api.load(ids.H001);
  steps.push(["信眾打開", loaded.ok, loaded.event.place, loaded.event.map, loaded.settings.bank ? "bank" : "", loaded.invite.reply]);
  await snap("H001 出席 3 位", await api.reply(ids.H001, "出席", 3));
  await snap("人數不對：不收", await api.reply(ids.H002, "出席", 0));
  await snap("H002 不克前來", await api.reply(ids.H002, "不克前來", 0));
  await snap("出席的不能隨喜", await api.gift(ids.H001, 600, "12345"));
  await snap("末五碼不對", await api.gift(ids.H002, 600, "123"));
  await snap("H002 隨喜 1200", await api.gift(ids.H002, 1200, "01234"));
  await snap("隨喜在路上不能作廢", await api.voidInvite(ids.H002, true));
  await snap("收的金額不對：不收", await api.receive(ids.H002, true, 600));
  await snap("收到 1200", await api.receive(ids.H002, true, 1200));
  await snap("改回未收", await api.receive(ids.H002, false));
  await snap("再收", await api.receive(ids.H002, true, 1200));
  await snap("H002 改成出席，隨喜還在", await api.reply(ids.H002, "出席", 1));
  await snap("H003 作廢", await api.voidInvite(ids.H003, true));
  await snap("作廢的不能回覆", await api.reply(ids.H003, "出席", 1));
  await snap("取消作廢", await api.voidInvite(ids.H003, false));
  api.day.value = "2027-03-02";
  await snap("過了截止日不能回覆", await api.reply(ids.H003, "出席", 1));
  await snap("找不到的邀請", await api.reply("nosuchinvite00", "出席", 1));
  return steps;
}

test("C14. 後端用假試算表真的跑：跟試用模式每一步都一樣（T9–T19）", async () => {
  const fromSheet = await scenario(sheetApi({ value: "2027-02-01" }));
  const fromDemo = await scenario(demoApi({ value: "2027-02-01" }));
  for (let i = 0; i < fromSheet.length; i++) assert.deepEqual(fromSheet[i], fromDemo[i], `第 ${i + 1} 步：${fromSheet[i][0]}`);
  const byLabel = Object.fromEntries(fromSheet.map((s) => [s[0], s]));
  assert.equal(byLabel["替所有戶做邀請（作廢的光明燈戶不算）"][3].length, 3);
  assert.deepEqual(byLabel["過了截止日不能回覆"].slice(1, 3), [false, "closed"]);
  assert.deepEqual(byLabel["地圖不是 Google 地圖：不收"].slice(1, 3), [false, "invalid"]);
  assert.equal(byLabel["信眾打開"][3], TAOYUAN, "信眾拿到存的地圖連結（T23）");
  assert.deepEqual(byLabel["隨喜在路上不能作廢"].slice(1, 3), [false, "state"]);
  const h2 = byLabel["H002 改成出席，隨喜還在"][3].find((r) => r[0] === "H002");
  assert.deepEqual(h2.slice(3), ["出席", 1, 1200, "01234", 1200, false]);
});

test("C15. 後端：信眾看不到密碼；異動紀錄有堂慶的每個動作；系統分頁不會被當成資料來源", async () => {
  const api = sheetApi({ value: "2027-02-01" });
  api.importHomes([home("H001", 1)]);
  const eventId = api.saveEvent(EVENT).event.id;
  api.inviteAll(eventId);
  const id = api.list(eventId).invites[0].id;
  const out = api.load(id);
  assert.ok(!JSON.stringify(out).includes("pw"), "回給信眾的資料沒有密碼");
  api.reply(id, "不克前來", 0);
  api.gift(id, 600, "12345");
  const log = api.gs.sheets.get("異動紀錄");
  const actions = log.rows.map((r) => r[1]).filter((a) => String(a).startsWith("堂慶"));
  assert.deepEqual(actions, ["堂慶回覆", "堂慶隨喜回報"]);
  const sources = api.gs.post({ action: "sourceRows", password: "pw" }).sheets.map((s) => s.name);
  assert.ok(!sources.includes("堂慶場次") && !sources.includes("堂慶邀請"), sources.join());
  assert.equal(api.gs.sheets.get("堂慶場次").cell(2, 5), "2027-03-01", "截止日存成文字，不會被改成日期");
});

test("C18. 後端：地圖存在最後一欄；舊的試算表（只有 7 欄、沒有地圖）的場次照樣讀得到，地圖是空的（T25）", () => {
  const api = sheetApi({ value: "2027-02-01" });
  api.saveEvent(EVENT);
  const events = api.gs.sheets.get("堂慶場次");
  assert.deepEqual([events.cell(1, 8), events.cell(2, 8)], ["地圖", TAOYUAN]);

  const old = sheetApi({ value: "2027-02-01" });
  const oldSheet = old.gs.book.insertSheet("堂慶場次");
  oldSheet.appendRow(["場次編號", "名稱", "時間", "地點", "截止日", "敬邀文字", "建立時間"]);
  oldSheet.appendRow(["Eold00000001", "115 年堂慶", "3 月", EVENT.place, "'2026-03-01", "", new Date()]);
  const listed = old.events().events[0];
  assert.deepEqual([listed.id, listed.place, listed.map], ["Eold00000001", EVENT.place, ""], "舊的列沒有地圖：空白");
  const again = old.saveEvent({ ...EVENT, id: listed.id, map: TAOYUAN });
  assert.equal(again.event?.map, TAOYUAN, "舊的一場改了地圖也存得進去");
  assert.equal(oldSheet.cell(1, 8), "地圖", "存的時候補上欄名");
});
