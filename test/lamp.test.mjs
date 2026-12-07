// 共用的 js/lamp.js（名目整理）、js/lamp-store.js（試算表讀寫）和 tools/lamp-sheet.gs 的測試。
// 2026-12-06 使用者決定：個人連結的頁（lamp.html、lamp-link.html）已拿掉，只留家戶登記和後台。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { untag } from "./untag.mjs";

const read = (f) => untag(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));
const exists = (f) => existsSync(new URL(`../${f}`, import.meta.url));
const load = async () => (exists("js/lamp.js") ? import("../js/lamp.js") : {});
const loadStore = async () => (exists("js/lamp-store.js") ? import("../js/lamp-store.js") : {});
const gs = exists("tools/lamp-sheet.gs") ? read("tools/lamp-sheet.gs") : "";

const CAT = { big: ["光明", "事業"], small: ["健康", "學業"] };

test("6/11. the catalogue: big and small lamps, at most 6 names each, tidy names", async () => {
  const { SIZES, MAX_PER_SIZE, cleanCatalog, lampKey } = await load();
  assert.deepEqual(SIZES, { big: "大燈", small: "小燈" });
  assert.equal(MAX_PER_SIZE, 6, "使用者：「各6」");
  assert.deepEqual(cleanCatalog({ big: [" 光明 ", "", "光明", "事業"], small: ["健康"] }), { big: ["光明", "事業"], small: ["健康"] }, "trimmed, blanks and repeats dropped");
  assert.equal(cleanCatalog({ big: Array.from({ length: 9 }, (_, i) => `燈${i}`), small: [] }).big.length, 6, "at most 6");
  assert.deepEqual(cleanCatalog(null), { big: [], small: [] }, "nothing: empty lists");
  assert.equal(cleanCatalog({ big: ["x".repeat(30)], small: [] }).big[0].length, 20, "names cut at 20");
  assert.equal(lampKey("big", "光明"), "big:光明");
});

test("11. reading and saving through the sheet, or the 試用模式 before it is set up", async () => {
  const { createStore } = await loadStore();
  assert.equal(typeof createStore, "function");
  const { DEMO_PASSWORD } = await load();
  // 試用模式：網址是空的
  const box = new Map();
  const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)) };
  const demo = createStore({ url: "", storage });
  assert.equal(demo.demo, true);
  const first = await demo.loadCatalog();
  assert.equal(first.big.length, 6, "試用: six 待填 places to start");
  assert.match(first.big[0], /待填/);
  assert.equal(DEMO_PASSWORD, "1234");
  assert.deepEqual(await demo.checkPassword("0000"), { ok: false, error: "password" });
  assert.deepEqual(await demo.checkPassword("1234"), { ok: true });
  assert.equal((await demo.saveCatalog("0000", CAT)).ok, false, "wrong password: not saved");
  assert.deepEqual(await demo.saveCatalog("1234", CAT), { ok: true });
  assert.deepEqual(await demo.loadCatalog(), CAT, "試用: kept on this device");
  assert.deepEqual(await demo.register({ action: "register", id: "x" }), { ok: true, demo: true }, "試用: nothing is really sent");
  // 12. 存不了（私密瀏覽）：不假裝存好
  const broken = createStore({ url: "", storage: { getItem: () => null, setItem: () => { throw new Error("full"); } } });
  assert.deepEqual(await broken.saveCatalog("1234", CAT), { ok: false, error: "storage" });
  assert.deepEqual(await createStore({ url: "", storage: null }).saveCatalog("1234", CAT), { ok: false, error: "storage" });
  // 開通以後：照網址跟試算表講話
  const calls = [];
  const fetchFn = async (url, opts = {}) => {
    calls.push({ url, method: opts.method ?? "GET", body: opts.body ? JSON.parse(opts.body) : null });
    const reply = url.includes("action=lamps") ? { ok: true, big: [" 光明 ", "光明"], small: ["健康"] } : { ok: true };
    return { json: async () => reply };
  };
  const real = createStore({ url: "https://script.test/exec", fetchFn, storage });
  assert.equal(real.demo, false);
  assert.deepEqual(await real.loadCatalog(), { big: ["光明"], small: ["健康"] }, "tidied after reading");
  assert.deepEqual(calls.at(-1), { url: "https://script.test/exec?action=lamps", method: "GET", body: null });
  await real.checkPassword("pw");
  assert.deepEqual(calls.at(-1).body, { action: "login", password: "pw" });
  await real.saveCatalog("pw", CAT);
  assert.deepEqual(calls.at(-1).body, { action: "setLamps", password: "pw", big: CAT.big, small: CAT.small });
  await real.register({ action: "register", id: "r1" });
  assert.deepEqual(calls.at(-1), { url: "https://script.test/exec", method: "POST", body: { action: "register", id: "r1" } });
});

test("5/8/11. the Google Sheet script", () => {
  assert.ok(gs, "tools/lamp-sheet.gs exists");
  assert.match(gs, /function doPost\(e\)/);
  assert.match(gs, /function doGet\(e\)/, "11. the pages read the names");
  assert.match(gs, /LockService/, "two people at once don't overwrite each other");
  assert.match(gs, /appendRow\(/);
  assert.match(gs, /\^\[=\+\\-@\]/, "formula injection is blocked");
  assert.match(gs, /createTextOutput\(JSON\.stringify/, "answers so the page knows it worked");
  assert.match(gs, /createTextFinder\(id\)\.matchEntireCell\(true\)/, "checks every id, not the last 500");
  assert.match(gs, /SpreadsheetApp\.flush\(\)/);
  assert.match(gs, /lamps\.length > 20/);
  assert.match(gs, /\["時間", "姓名", "新信眾", "農曆生日", "地址", "照樞理建議", "登記的燈", "樞理建議的燈", "編號"\]/);
  // 11. 名目、密碼
  assert.match(gs, /const NAMES = "燈的名目"/);
  assert.match(gs, /const SETTINGS = "設定"/);
  assert.match(gs, /getRange\("B1"\)/, "the password is in 設定!B1");
  assert.match(gs, /action === "setLamps"/);
  assert.match(gs, /action === "login"/);
  assert.match(gs, /CacheService/, "10 wrong passwords: wait 10 minutes");
  assert.match(gs, /MAX_PER_SIZE = 6/);
  // 12. Codex
  assert.match(gs, /cache\.remove\("bad-tries"\)/, "a correct password clears the count");
  const doPost = gs.match(/function doPost[\s\S]*?\n}/)[0];
  const kinds = [...doPost.matchAll(/action === "(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(kinds, ["login", "setLamps", "register", "importHouseholds", "listHouseholds", "markPaid", "confirmHousehold", "reportPayment", "voidHousehold", "unvoidHousehold", "voidAll", "refundHousehold", "sourceRows"], "only these kinds of request (household ones from test/household.test.mjs, sourceRows from test/source-sheet.test.mjs)");
  // 2026-12-05：素材後台的動作交給 tools/asset-sheet.gs 的 assetAction（只認它自己那幾個，其他回 null；test/asset-admin.test.mjs）
  // 2026-12-07：祭改的動作交給 tools/jigai-sheet.gs 的 jigaiAction（只認自己的，其他回 null；test/jigai-run.test.mjs）
  // 2026-12-06：堂慶的動作先交給 tools/celebration-sheet.gs 的 celebrationAction（同樣只認自己的，其他回 null；test/celebration-run.test.mjs）
  assert.match(doPost, /return sourceRows\(data\);\s*const celebration = typeof celebrationAction === "function" \? celebrationAction\(data\) : null;[^\n]*\n\s*if \(celebration\) return celebration;\s*const jigai = typeof jigaiAction === "function" \? jigaiAction\(data\) : null;[^\n]*\n\s*if \(jigai\) return jigai;\s*const asset = typeof assetAction === "function" \? assetAction\(data\) : null;[^\n]*\n\s*if \(asset\) return asset;\s*return answer\(\{ ok: false, error: "unknown" \}\)/, "anything else is refused");
  assert.match(gs, /error: "names changed"/, "registration checks the lamps against the current names");
  assert.match(gs, /\^\[=\+\\-@\][\s\S]{0,40}return null|startsLikeFormula/, "names can't start like a formula");
});
