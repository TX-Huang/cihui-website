// 祭改後端（tools/jigai-sheet.gs）用假的試算表真的跑，跟試用模式（js/jigai-store.js）跑同一組情境，
// 每一步的結果和名單要一樣；再亂按幾千次，總計永遠對得上、金額永遠照價目、沒有人確認到舊項目。規格 docs/spec-jigai.md 第 6 節。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../js/lamp-store.js";
import { createJigaiStore } from "../js/jigai-store.js";
import { JG_ITEMS, JG_STATUS, jgPlanTotal, jgTotals } from "../js/jigai.js";
import { loadScript } from "./fake-sheet.mjs";

const home = (hid, n) => ({
  hid,
  name: `${hid}家`,
  address: "某地",
  people: Array.from({ length: n }, (_, i) => ({ uid: `${hid}0${i + 1}`, name: `${hid}-${i}`, birth: "56.01.05", hour: "巳", zodiac: "", address: "某地", lamps: [{ name: "身體健康", size: "big" }] }))
});

function sheetApi(day) {
  const gs = loadScript({ today: () => day.value });
  const p = "pw";
  return {
    importHomes: (homes) => gs.post({ action: "importHouseholds", password: p, households: homes }),
    voidHome: (id) => gs.post({ action: "voidHousehold", password: p, id }),
    saveRound: (r) => gs.post({ action: "jigaiSaveRound", password: p, round: r }),
    makeAll: (roundId) => gs.post({ action: "jigaiMakeAll", password: p, roundId }),
    list: (roundId) => gs.post({ action: "jigaiList", password: p, roundId }),
    load: (id) => gs.get({ action: "jigai", id }),
    confirm: (id, version) => gs.post({ action: "jigaiConfirm", id, version }),
    report: (id, last5, version) => gs.post({ action: "jigaiReport", id, last5, version }),
    plan: (id, plan) => gs.post({ action: "jigaiPlan", password: p, id, plan }),
    receive: (id, received, seen) => gs.post({ action: "jigaiReceive", password: p, id, received, seen }),
    giveBack: (id) => gs.post({ action: "jigaiReturn", password: p, id }),
    voidSlip: (id, voided) => gs.post({ action: "jigaiVoid", password: p, id, voided })
  };
}

function demoApi(day) {
  const box = new Map();
  const storage = { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
  const lamp = createStore({ url: "", storage });
  const s = createJigaiStore({ url: "", storage, today: () => day.value });
  const p = "1234";
  return {
    importHomes: (homes) => lamp.importHouseholds(p, homes),
    voidHome: (id) => lamp.voidHousehold(p, id),
    saveRound: (r) => s.saveRound(p, r),
    makeAll: (roundId) => s.makeAll(p, roundId),
    list: (roundId) => s.listSlips(p, roundId),
    load: (id) => s.loadSlip(id),
    confirm: (id, version) => s.confirm(id, version),
    report: (id, last5, version) => s.report(id, last5, version),
    plan: (id, plan) => s.plan(p, id, plan),
    receive: (id, received, seen) => s.markReceived(p, id, received, seen),
    giveBack: (id) => s.returnSlip(p, id),
    voidSlip: (id, voided) => s.voidSlip(p, id, voided)
  };
}

// 編號是亂碼、時間欄只有試算表有：比對前換成順序號、只留兩邊都有的欄
function shape(out, names) {
  const slip = (s) => ({
    id: names(s.id),
    hid: s.hid,
    name: s.name,
    status: s.status,
    total: s.total,
    last5: s.last5,
    received: s.received,
    voided: s.voided,
    version: s.version,
    people: s.people
  });
  const { ok, error, repeat, made } = out;
  return { ok, error, repeat, made, slip: out.slip && slip(out.slip), slips: out.slips?.map(slip) };
}

async function both(fn, names) {
  const [a, b] = await Promise.all(fn.map((f) => f()));
  assert.deepEqual(shape(b, names.demo), shape(a, names.sheet));
  return [a, b];
}

// 小小的亂數（固定種子，失敗時重跑得出來）
function rng(seed) {
  let x = seed >>> 0;
  return (n) => {
    x = (x * 1664525 + 1013904223) >>> 0;
    return x % n;
  };
}

async function run(seed, steps) {
  const day = { value: "2027-02-01" };
  const sheet = sheetApi(day);
  const demo = demoApi(day);
  const numbering = () => {
    const idMap = new Map();
    return (id) => {
      if (!idMap.has(id)) idMap.set(id, `#${idMap.size}`);
      return idMap.get(id);
    };
  };
  const names = { sheet: numbering(), demo: numbering() };
  const homes = [home("H001", 2), home("H002", 1), home("H003", 3), home("H004", 1)];
  const [hs, hd] = await Promise.all([sheet.importHomes(homes), demo.importHomes(homes)]);
  await Promise.all([sheet.voidHome(hs.made[3].id), demo.voidHome(hd.made[3].id)]);
  const round = { name: "116 年新春祭改", date: "2027-02-20", deadline: "2027-02-10" };
  const [rs, rd] = await Promise.all([sheet.saveRound(round), demo.saveRound(round)]);
  await both([() => sheet.makeAll(rs.round.id), () => demo.makeAll(rd.round.id)], names);
  // 兩邊的單照順序配對
  const [ls, ld] = await both([() => sheet.list(rs.round.id), () => demo.list(rd.round.id)], names);
  const pairs = ls.slips.map((s, i) => [s, ld.slips[i]]);
  assert.equal(pairs.length, 3);
  const pick = rng(seed);
  const seenVersion = pairs.map((p) => p[0].version); // 信眾手上那一頁看到的版本（可能是舊的）
  for (let step = 0; step < steps; step++) {
    const k = pick(pairs.length);
    const [s, d] = pairs[k];
    const [cur] = await both([() => sheet.load(s.id), () => demo.load(d.id)], names);
    const slip = cur.slip;
    const act = pick(10);
    if (act === 0) {
      const plan = slip.people.map((p) => ({ uid: p.uid, items: pick(4) === 0 ? [] : ["base", ...JG_ITEMS.slice(1).filter(() => pick(3) === 0).map((i) => i.id)] }));
      if (pick(8) === 0) plan.push({ uid: "nobody", items: ["base"] });
      await both([() => sheet.plan(s.id, plan), () => demo.plan(d.id, plan)], names);
    } else if (act === 1 || act === 2) {
      const v = pick(4) === 0 ? seenVersion[k] : slip.version;
      const [out] = await both([() => sheet.confirm(s.id, v), () => demo.confirm(d.id, v)], names);
      // J16b：確認成功的，看到的一定是現在的版本
      if (out.ok) assert.equal(v, slip.version);
      seenVersion[k] = slip.version;
    } else if (act === 3) {
      const last5 = pick(5) === 0 ? "12a45" : "12345";
      await both([() => sheet.report(s.id, last5, slip.version), () => demo.report(d.id, last5, slip.version)], names);
    } else if (act === 4) {
      const seen = pick(4) === 0 ? slip.total + 1 : slip.total;
      await both([() => sheet.receive(s.id, true, seen), () => demo.receive(d.id, true, seen)], names);
    } else if (act === 5) await both([() => sheet.receive(s.id, false), () => demo.receive(d.id, false)], names);
    else if (act === 6) await both([() => sheet.giveBack(s.id), () => demo.giveBack(d.id)], names);
    else if (act === 7) await both([() => sheet.voidSlip(s.id, true), () => demo.voidSlip(d.id, true)], names);
    else if (act === 8) await both([() => sheet.voidSlip(s.id, false), () => demo.voidSlip(d.id, false)], names);
    else day.value = pick(5) === 0 ? "2027-02-11" : "2027-02-01";
    const [after] = await both([() => sheet.list(rs.round.id), () => demo.list(rd.round.id)], names);
    for (const x of after.slips) {
      assert.equal(x.total, jgPlanTotal(x.people), "金額照價目算");
      if (x.status === JG_STATUS.paid) assert.equal(x.received, x.total);
      else assert.equal(x.received, 0);
      if (x.status !== JG_STATUS.pending) assert.ok(x.total > 0, "合計 0 的不會確認");
    }
    const t = jgTotals(after.slips);
    assert.equal(t.pending + t.nothing + t.confirmed + t.reported + t.paid, t.homes);
  }
}

test("試用模式和真的試算表：照順序走一遍，每一步都一樣", async () => {
  await run(1, 60);
});

test("亂按幾千次：兩邊一樣、金額照價目、沒有確認到舊項目、總計對得上", async () => {
  for (let seed = 2; seed < 12; seed++) await run(seed, 300);
});
