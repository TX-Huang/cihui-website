// 祭改（一戶一個連結）：規則。規格 docs/spec-jigai.md（J7–J30）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  JG_ITEMS,
  JG_STATUS,
  jgCleanItems,
  jgPlanTotal,
  jgAfterPlan,
  jgAfterConfirm,
  jgAfterReport,
  jgAfterReceive,
  jgAfterUnreceive,
  jgAfterReturn,
  jgAfterVoid,
  jgAfterUnvoid,
  jgTotals,
  jgCleanRound,
  jigaiLink,
  readJigaiHash,
  itemNames
} from "../js/jigai.js";
import { JIEGAI_BASE, JIEGAI_ADDONS } from "../js/blueprint.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const slip = (over = {}) => ({ status: JG_STATUS.pending, total: 700, last5: "", received: 0, voided: false, version: 1, ...over });
const round = { name: "116 年新春祭改", date: "2027-02-20", deadline: "2027-02-10" };
const today = "2027-02-01";

test("J27. 價目跟服務頁的祭改小問答同一份（js/blueprint.js）", () => {
  assert.deepEqual(
    JG_ITEMS.map((i) => [i.id, i.name, i.price]),
    [JIEGAI_BASE, ...JIEGAI_ADDONS].map((i) => [i.id, i.name, i.price])
  );
});

test("J27. js/jigai.js 和 tools/jigai-sheet.gs 的規則一字不差", () => {
  const block = (src) => src.match(/\/\/ <jigai-rules>[\s\S]*?\/\/ <\/jigai-rules>/)?.[0];
  assert.ok(block(read("js/jigai.js")));
  assert.equal(block(read("tools/jigai-sheet.gs")), block(read("js/jigai.js")));
});

test("J19. 一個人的項目：空＝這次不做；有做就一定有基本祭改；照價目順序、不重複；不認得的不收", () => {
  assert.deepEqual(jgCleanItems([]), []);
  assert.deepEqual(jgCleanItems(["bucaiku", "base", "base"]), ["base", "bucaiku"]);
  assert.equal(jgCleanItems(["bucaiku"]), null, "沒有基本祭改");
  assert.equal(jgCleanItems(["base", "nope"]), null);
  assert.equal(jgCleanItems("base"), null);
});

test("J10/J26. 小計、總計照價目算", () => {
  const plan = [
    { uid: "H00101", items: ["base", "bucaiku"] },
    { uid: "H00102", items: [] },
    { uid: "H00103", items: ["base"] }
  ];
  assert.equal(jgPlanTotal(plan), 700 + 1100 + 700);
});

test("J19. 樞理排項目：只有待確認的能改，改了版本加一；已確認的要先退回", () => {
  assert.deepEqual(jgAfterPlan(slip(), 1800), slip({ total: 1800, version: 2 }));
  assert.equal(jgAfterPlan(slip({ status: JG_STATUS.confirmed }), 1800), null);
  assert.equal(jgAfterPlan(slip({ voided: true }), 1800), null);
});

test("J11/J16/J16b. 確認：版本要對、合計要大於 0、沒過截止日、沒作廢", () => {
  assert.equal(jgAfterConfirm(slip(), round, today, 1).status, JG_STATUS.confirmed);
  assert.equal(jgAfterConfirm(slip(), round, today, 0), null, "J16b 看到的是舊的項目");
  assert.equal(jgAfterConfirm(slip({ total: 0 }), round, today, 1), null, "J16 全家都沒排");
  assert.equal(jgAfterConfirm(slip(), round, "2027-02-11", 1), null, "過了截止日");
  assert.equal(jgAfterConfirm(slip({ voided: true }), round, today, 1), null);
  assert.equal(jgAfterConfirm(slip({ status: JG_STATUS.confirmed }), round, today, 1), null, "J15 第二次送出");
});

test("J12. 回報末五碼：已確認、版本對、五個數字", () => {
  const ok = slip({ status: JG_STATUS.confirmed });
  assert.deepEqual(jgAfterReport(ok, "12345", 1), { ...ok, status: JG_STATUS.reported, last5: "12345" });
  assert.equal(jgAfterReport(ok, "1234", 1), null);
  assert.equal(jgAfterReport(ok, "12345", 2), null);
  assert.equal(jgAfterReport(slip(), "12345", 1), null);
});

test("J22. 收款：金額要跟樞理畫面上的一樣；改回未收；收過的不能退回", () => {
  const reported = slip({ status: JG_STATUS.reported, last5: "12345" });
  const paid = jgAfterReceive(reported, 700);
  assert.deepEqual(paid, { ...reported, status: JG_STATUS.paid, received: 700 });
  assert.equal(jgAfterReceive(reported, 1400), null);
  assert.deepEqual(jgAfterUnreceive(paid), reported);
  assert.equal(jgAfterReturn(paid), null);
});

test("J13/J22. 退回重新確認：已確認、已回報都能退，末五碼留著，版本加一", () => {
  const reported = slip({ status: JG_STATUS.reported, last5: "12345" });
  assert.deepEqual(jgAfterReturn(reported), { ...reported, status: JG_STATUS.pending, version: 2 });
  assert.deepEqual(jgAfterReturn(slip({ status: JG_STATUS.confirmed })), slip({ version: 2 }));
  assert.equal(jgAfterReturn(slip()), null);
});

test("J14. 作廢：錢在路上（已回報）或收過的不能作廢；取消作廢", () => {
  const voided = jgAfterVoid(slip());
  assert.equal(voided.voided, true);
  assert.equal(jgAfterVoid(slip({ status: JG_STATUS.reported })), null);
  assert.equal(jgAfterVoid(slip({ status: JG_STATUS.paid, received: 700 })), null);
  assert.equal(jgAfterUnvoid(voided).voided, false);
  assert.equal(jgAfterConfirm(voided, round, today, 1), null);
});

test("J21. 總計：各狀態幾戶、各項目幾位（確認以後的才算）、應付、已回報、已收到", () => {
  const slips = [
    { ...slip({ status: JG_STATUS.paid, total: 1800, received: 1800 }), people: [{ items: ["base", "bucaiku"] }] },
    { ...slip({ status: JG_STATUS.reported, total: 1400, last5: "11111" }), people: [{ items: ["base"] }, { items: ["base"] }] },
    { ...slip({ total: 700 }), people: [{ items: ["base"] }] },
    { ...slip({ total: 0 }), people: [{ items: [] }] },
    { ...slip({ voided: true, total: 700 }), people: [{ items: ["base"] }] }
  ];
  const t = jgTotals(slips);
  assert.deepEqual(
    { homes: t.homes, pending: t.pending, confirmed: t.confirmed, reported: t.reported, paid: t.paid, nothing: t.nothing, voided: t.voided },
    { homes: 4, pending: 1, confirmed: 0, reported: 1, paid: 1, nothing: 1, voided: 1 }
  );
  assert.deepEqual(t.items, { base: 3, qihuanfu: 0, buyun: 0, bujiayun: 0, bukaoyun: 0, bucaiku: 1 });
  assert.equal(t.due, 1800 + 1400 + 700);
  assert.equal(t.reportedSum, 1400);
  assert.equal(t.receivedSum, 1800);
});

test("J17. 一期：名稱必填 40 字、日期 60 字、截止日 YYYY-MM-DD 或空白；不能像公式", () => {
  assert.deepEqual(jgCleanRound({ name: " 116 年新春祭改 ", date: "2027-02-20（六）", deadline: "" }), { name: "116 年新春祭改", date: "2027-02-20（六）", deadline: "" });
  assert.equal(jgCleanRound({ name: "", date: "x" }), null);
  assert.equal(jgCleanRound({ name: "=HYPERLINK()", date: "x" }), null);
  assert.equal(jgCleanRound({ name: "a", date: "x", deadline: "2/10" }), null);
});

test("連結：編號在 # 後面；讀得回來", () => {
  const url = jigaiLink("https://example.org/site/", "abcdefghij0123456789", true);
  assert.equal(url, "https://example.org/site/jigai.html?demo=1#j=abcdefghij0123456789");
  assert.equal(readJigaiHash("#j=abcdefghij0123456789"), "abcdefghij0123456789");
  assert.equal(readJigaiHash("#j=bad id"), null);
});

test("J8. 項目顯示名稱", () => {
  assert.deepEqual(itemNames(["base", "bucaiku"]), ["祭改", "補財庫"]);
});
