// 祭改後端：在 Node 裡真的跑 tools/lamp-sheet.gs + tools/jigai-sheet.gs（假試算表）。規格 docs/spec-jigai.md J17–J30。
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./fake-sheet.mjs";

const PW = "pw";
const person = (uid, name) => ({ uid, name, birth: "61.09.18", hour: "巳", zodiac: "鼠", address: "高雄市1號", lamps: [{ name: "身體健康", size: "big" }] });

function setup({ today = "2027-02-01" } = {}) {
  let day = today;
  const gs = loadScript({ today: () => day });
  const made = gs.post({
    action: "importHouseholds",
    password: PW,
    households: [
      { hid: "H001", name: "甲家", address: "高雄市1號", people: [person("H00101", "甲一"), person("H00102", "甲二")] },
      { hid: "H002", name: "乙家", address: "高雄市2號", people: [person("H00201", "乙一")] },
      { hid: "H003", name: "丙家", address: "高雄市3號", people: [person("H00301", "丙一")] }
    ]
  });
  assert.equal(made.ok, true, JSON.stringify(made));
  assert.equal(gs.post({ action: "voidHousehold", password: PW, id: made.made[2].id }).ok, true);
  const round = gs.post({ action: "jigaiSaveRound", password: PW, round: { name: "116 年新春祭改", date: "2027-02-20", deadline: "2027-02-10" } });
  assert.equal(round.ok, true, JSON.stringify(round));
  const roundId = round.round.id;
  const all = gs.post({ action: "jigaiMakeAll", password: PW, roundId });
  assert.equal(all.ok, true, JSON.stringify(all));
  const list = () => gs.post({ action: "jigaiList", password: PW, roundId });
  const slipOf = (hid) => list().slips.find((s) => s.hid === hid);
  return { gs, roundId, all, list, slipOf, setDay: (d) => (day = d) };
}

test("J18. 替所有戶做祭改單：沒作廢的每戶一張；再按一次不重複；每人預設基本祭改", () => {
  const { gs, roundId, all, list } = setup();
  assert.equal(all.made, 2);
  assert.equal(gs.post({ action: "jigaiMakeAll", password: PW, roundId }).made, 0);
  const slips = list().slips;
  assert.deepEqual(slips.map((s) => [s.hid, s.name, s.total, s.status, s.version]), [
    ["H001", "甲家", 1400, "未確認", 1],
    ["H002", "乙家", 700, "未確認", 1]
  ]);
  assert.deepEqual(slips[0].people.map((p) => [p.uid, p.name, p.items]), [
    ["H00101", "甲一", ["base"]],
    ["H00102", "甲二", ["base"]]
  ]);
});

test("J25. 沒有密碼不能開期、做單、看名單、排項目、收款、退回、作廢", () => {
  const { gs, roundId, slipOf } = setup();
  const id = slipOf("H001").id;
  for (const data of [
    { action: "jigaiSaveRound", round: { name: "x", date: "y" } },
    { action: "jigaiMakeAll", roundId },
    { action: "jigaiList", roundId },
    { action: "jigaiRounds" },
    { action: "jigaiPlan", id, plan: [] },
    { action: "jigaiReceive", id, received: true, seen: 1400 },
    { action: "jigaiReturn", id },
    { action: "jigaiVoid", id, voided: true }
  ]) {
    const out = gs.post({ ...data, password: "wrong" });
    assert.equal(out.ok, false, data.action);
  }
});

test("J7/J30. 信眾打開連結：看到這一期、戶名、每個人的姓名生日時辰和項目；沒有地址、沒有密碼", () => {
  const { gs, slipOf } = setup();
  const out = gs.get({ action: "jigai", id: slipOf("H001").id });
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.equal(out.round.name, "116 年新春祭改");
  assert.equal(out.slip.name, "甲家");
  assert.deepEqual(out.slip.people[0], { uid: "H00101", name: "甲一", birth: "61.09.18", hour: "巳", items: ["base"] });
  assert.doesNotMatch(JSON.stringify(out), /高雄市|"pw"/);
  assert.equal(gs.get({ action: "jigai", id: "nope-nope-nope" }).error, "not found");
});

test("J19/J26. 樞理排項目：金額照伺服器的價目算（網頁送的數字不理）；版本加一；這位不做", () => {
  const { gs, slipOf } = setup();
  const id = slipOf("H001").id;
  const out = gs.post({ action: "jigaiPlan", password: PW, id, total: 1, plan: [{ uid: "H00101", items: ["bucaiku", "base"] }, { uid: "H00102", items: [] }] });
  assert.equal(out.ok, true, JSON.stringify(out));
  const s = slipOf("H001");
  assert.equal(s.total, 1800);
  assert.equal(s.version, 2);
  assert.deepEqual(s.people.map((p) => p.items), [["base", "bucaiku"], []]);
  assert.equal(gs.post({ action: "jigaiPlan", password: PW, id, plan: [{ uid: "H00101", items: ["bucaiku"] }] }).error, "invalid", "沒有基本祭改");
  assert.equal(gs.post({ action: "jigaiPlan", password: PW, id, plan: [{ uid: "H99999", items: ["base"] }] }).error, "invalid", "不是這戶的人");
});

test("J11/J15/J16b. 信眾確認：版本要對；按兩次回 repeat；樞理剛改過回 changed", () => {
  const { gs, slipOf } = setup();
  const id = slipOf("H001").id;
  gs.post({ action: "jigaiPlan", password: PW, id, plan: [{ uid: "H00101", items: ["base", "buyun"] }, { uid: "H00102", items: ["base"] }] });
  assert.equal(gs.post({ action: "jigaiConfirm", id, version: 1 }).error, "changed");
  const ok = gs.post({ action: "jigaiConfirm", id, version: 2 });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.slip.status, "已確認");
  const again = gs.post({ action: "jigaiConfirm", id, version: 2 });
  assert.equal(again.ok, true);
  assert.equal(again.repeat, true);
  assert.equal(gs.post({ action: "jigaiPlan", password: PW, id, plan: [{ uid: "H00101", items: ["base"] }, { uid: "H00102", items: [] }] }).error, "state", "已確認的要先退回");
});

test("J16. 全家都不做：不能確認", () => {
  const { gs, slipOf } = setup();
  const id = slipOf("H002").id;
  gs.post({ action: "jigaiPlan", password: PW, id, plan: [{ uid: "H00201", items: [] }] });
  assert.equal(gs.post({ action: "jigaiConfirm", id, version: 2 }).ok, false);
});

test("截止日過了不能確認", () => {
  const { gs, slipOf, setDay } = setup();
  setDay("2027-02-11");
  assert.equal(gs.post({ action: "jigaiConfirm", id: slipOf("H002").id, version: 1 }).error, "closed");
});

test("J12/J22. 回報末五碼 → 樞理收款（金額要對）→ 改回未收 → 收款；退回重新確認留末五碼", () => {
  const { gs, slipOf } = setup();
  const id = slipOf("H002").id;
  gs.post({ action: "jigaiConfirm", id, version: 1 });
  assert.equal(gs.post({ action: "jigaiReport", id, last5: "12345", version: 1 }).slip.status, "已回報");
  assert.equal(gs.post({ action: "jigaiReceive", password: PW, id, received: true, seen: 1400 }).ok, false);
  assert.equal(gs.post({ action: "jigaiReceive", password: PW, id, received: true, seen: 700 }).ok, true);
  assert.equal(slipOf("H002").received, 700);
  assert.equal(gs.post({ action: "jigaiReturn", password: PW, id }).ok, false, "收過的不能退回");
  assert.equal(gs.post({ action: "jigaiReceive", password: PW, id, received: false }).ok, true);
  const back = gs.post({ action: "jigaiReturn", password: PW, id });
  assert.equal(back.ok, true);
  const s = slipOf("H002");
  assert.deepEqual([s.status, s.last5, s.version, s.received], ["未確認", "12345", 2, 0]);
});

test("J14. 作廢：信眾看到 voided、不能確認；取消作廢", () => {
  const { gs, slipOf } = setup();
  const id = slipOf("H002").id;
  assert.equal(gs.post({ action: "jigaiVoid", password: PW, id, voided: true }).ok, true);
  assert.equal(gs.get({ action: "jigai", id }).slip.voided, true);
  assert.equal(gs.post({ action: "jigaiConfirm", id, version: 1 }).error, "voided");
  assert.equal(gs.post({ action: "jigaiVoid", password: PW, id, voided: false }).ok, true);
  assert.equal(gs.post({ action: "jigaiConfirm", id, version: 1 }).ok, true);
});

test("J24. 每個動作記到異動紀錄", () => {
  const { gs, slipOf } = setup();
  const id = slipOf("H002").id;
  gs.post({ action: "jigaiConfirm", id, version: 1 });
  const log = gs.book.getSheetByName("異動紀錄").rows.map((r) => r.join("|"));
  assert.ok(log.some((r) => r.includes("祭改確認")), log.join("\n"));
});

test("J17. 一期的資料不對：不收；改名稱", () => {
  const { gs, roundId } = setup();
  assert.equal(gs.post({ action: "jigaiSaveRound", password: PW, round: { name: "", date: "x" } }).error, "invalid");
  const out = gs.post({ action: "jigaiSaveRound", password: PW, round: { id: roundId, name: "改名", date: "2027-02-21", deadline: "" } });
  assert.equal(out.round.name, "改名");
  assert.deepEqual(gs.post({ action: "jigaiRounds", password: PW }).rounds.map((r) => r.name), ["改名"]);
});
